import { q, uid, json } from '../db';

/**
 * Persistent task queue (SQLite-backed). Survives restarts; workers poll and lock tasks atomically.
 * - idempotency_key prevents duplicate tasks (e.g. two "apply" tasks for the same authorization)
 * - bounded retries with exponential backoff
 * - "blocked" = needs a human action; never retried automatically
 */
export type TaskType = 'scout' | 'prepare_application' | 'apply' | 'company_research' | 'refresh_jobs' | 'inbox_analyze';

export interface Task { id: string; user_id: string | null; type: TaskType; payload: any; attempts: number; max_attempts: number }

export class BlockedError extends Error {
  constructor(public reason: string, public action: string, public data?: any) {
    super(reason);
  }
}

type Handler = (t: Task) => Promise<any>;
const handlers = new Map<TaskType, Handler>();
export function registerHandler(type: TaskType, h: Handler) {
  handlers.set(type, h);
}

export function enqueue(type: TaskType, userId: string | null, payload: any, opts: { idempotencyKey?: string; maxAttempts?: number; delaySec?: number } = {}) {
  if (opts.idempotencyKey) {
    const ex = q.get<any>('SELECT id,status FROM agent_tasks WHERE idempotency_key=?', [opts.idempotencyKey]);
    if (ex) return ex.id as string;
  }
  const id = uid('tk_');
  q.run(
    `INSERT INTO agent_tasks (id,user_id,type,payload,max_attempts,run_after,idempotency_key) VALUES (?,?,?,?,?,datetime('now', ?),?)`,
    [id, userId, type, payload, opts.maxAttempts ?? 3, `+${opts.delaySec ?? 0} seconds`, opts.idempotencyKey ?? null],
  );
  kick();
  return id;
}

export function cancelTasks(where: { userId: string; type?: TaskType; applicationId?: string }) {
  const rows = q.all<any>("SELECT id,payload FROM agent_tasks WHERE user_id=? AND status IN ('queued','blocked') AND (? IS NULL OR type=?)", [where.userId, where.type ?? null, where.type ?? null]);
  for (const r of rows) {
    if (where.applicationId && json<any>(r.payload, {}).applicationId !== where.applicationId) continue;
    q.run("UPDATE agent_tasks SET status='cancelled', updated_at=datetime('now') WHERE id=?", [r.id]);
  }
}

function claim(): Task | null {
  return q.tx(() => {
    // Skip tasks of users who paused their agent (except company research, which has no side effects).
    const row = q.get<any>(
      `SELECT t.* FROM agent_tasks t LEFT JOIN candidate_profiles p ON p.user_id=t.user_id
       WHERE t.status='queued' AND t.run_after<=datetime('now') AND (p.agent_paused IS NULL OR p.agent_paused=0 OR t.type='company_research')
       ORDER BY t.created_at LIMIT 1`,
    );
    if (!row) return null;
    q.run("UPDATE agent_tasks SET status='running', locked_at=datetime('now'), attempts=attempts+1, updated_at=datetime('now') WHERE id=?", [row.id]);
    return { ...row, payload: json(row.payload, {}), attempts: row.attempts + 1 };
  });
}

let running = 0;
const CONCURRENCY = 2;
let timer: NodeJS.Timeout | null = null;

async function runOne(t: Task) {
  const h = handlers.get(t.type);
  if (!h) {
    q.run("UPDATE agent_tasks SET status='failed', last_error=? WHERE id=?", [`no handler for ${t.type}`, t.id]);
    return;
  }
  try {
    const result = await h(t);
    q.run("UPDATE agent_tasks SET status='done', result=?, last_error=NULL, updated_at=datetime('now') WHERE id=?", [result ?? null, t.id]);
  } catch (e: any) {
    if (e instanceof BlockedError) {
      q.run("UPDATE agent_tasks SET status='blocked', last_error=?, result=?, updated_at=datetime('now') WHERE id=?", [e.reason, { action: e.action, data: e.data }, t.id]);
      return;
    }
    const msg = String(e?.message || e).slice(0, 500);
    if (t.attempts >= t.max_attempts) {
      q.run("UPDATE agent_tasks SET status='failed', last_error=?, updated_at=datetime('now') WHERE id=?", [msg, t.id]);
      try {
        await failureHooks.get(t.type)?.(t, msg);
      } catch {}
    } else {
      const backoff = 20 * 2 ** (t.attempts - 1);
      q.run("UPDATE agent_tasks SET status='queued', last_error=?, run_after=datetime('now', ?), updated_at=datetime('now') WHERE id=?", [msg, `+${backoff} seconds`, t.id]);
    }
  }
}

const failureHooks = new Map<TaskType, (t: Task, err: string) => Promise<void> | void>();
export function onFinalFailure(type: TaskType, fn: (t: Task, err: string) => Promise<void> | void) {
  failureHooks.set(type, fn);
}

export function kick() {
  setImmediate(pump);
}
async function pump() {
  while (running < CONCURRENCY) {
    const t = claim();
    if (!t) break;
    running++;
    runOne(t).finally(() => {
      running--;
      kick();
    });
  }
}

export function startWorker() {
  // Recover tasks stuck in "running" after a crash.
  q.run("UPDATE agent_tasks SET status='queued' WHERE status='running' AND locked_at < datetime('now','-10 minutes')");
  if (timer) return;
  timer = setInterval(pump, 3000);
  pump();
}
