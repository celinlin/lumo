import { createRequire } from 'node:module';
import type { DatabaseSync as DBType } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../env';

// Silence the one-time experimental warning for node:sqlite.
const origEmit = process.emitWarning;
(process as any).emitWarning = (w: any, ...a: any[]) => (String(w).includes('SQLite') ? undefined : (origEmit as any).call(process, w, ...a));

// createRequire: keeps node:sqlite loadable under vite-node (tests) which doesn't know this builtin yet.
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as { DatabaseSync: typeof DBType };
export const db = new DatabaseSync(env.dbPath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
db.exec(fs.readFileSync(path.join(process.cwd(), 'server/db/schema.sql'), 'utf8'));

/** Additive migrations: add a column only if it does not exist yet. Never drops or rewrites data. */
function addColumn(table: string, column: string, decl: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${decl}`);
}
addColumn('jobs', 'seniority', 'TEXT');
addColumn('jobs', 'missions', "TEXT NOT NULL DEFAULT '[]'");
addColumn('jobs', 'content_hash', 'TEXT');
addColumn('jobs', 'first_seen_at', 'TEXT');
addColumn('jobs', 'updated_at', 'TEXT');
addColumn('jobs', 'removed_at', 'TEXT');
addColumn('jobs', 'board_id', 'TEXT');
addColumn('companies', 'logo_checked_at', 'TEXT');
addColumn('companies', 'logo_v', 'INTEGER');
addColumn('scout_boards', 'domain', 'TEXT');
addColumn('scout_boards', 'last_duration_ms', 'INTEGER');
addColumn('scout_boards', 'last_error', 'TEXT');
addColumn('scout_boards', 'failures', 'INTEGER NOT NULL DEFAULT 0');
addColumn('scout_boards', 'created_at', 'TEXT');
// Application pipeline (additive): the exact dossier the user authorized is snapshotted with its authorization,
// and a persistent "submit started" marker makes a crash after the click impossible to turn into a second submission.
addColumn('application_authorizations', 'snapshot', 'TEXT');
addColumn('application_authorizations', 'batch_id', 'TEXT');
addColumn('application_authorizations', 'submit_started_at', 'TEXT');
addColumn('job_sources', 'content_hash', 'TEXT');
addColumn('jobs', 'check_failures', 'INTEGER NOT NULL DEFAULT 0');
addColumn('jobs', 'last_verify_at', 'TEXT');
addColumn('scout_boards', 'origin', "TEXT NOT NULL DEFAULT 'platform'"); // platform | admin | watch
db.exec("CREATE INDEX IF NOT EXISTS jobs_status_pub ON jobs(status, published_at)");
db.exec("CREATE INDEX IF NOT EXISTS jobs_board ON jobs(board_id)");

export const uid = (p = '') => p + crypto.randomUUID().replace(/-/g, '').slice(0, 20);
export const now = () => new Date().toISOString();

type P = Record<string, any> | any[];
function bind(params?: P) {
  if (!params) return [];
  if (Array.isArray(params)) return params.map(norm);
  const o: Record<string, any> = {};
  for (const [k, v] of Object.entries(params)) o[k] = norm(v);
  return [o];
}
function norm(v: any) {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v !== null && typeof v === 'object') return JSON.stringify(v);
  return v;
}

export const q = {
  get<T = any>(sql: string, params?: P): T | undefined {
    return db.prepare(sql).get(...(bind(params) as [])) as T | undefined;
  },
  all<T = any>(sql: string, params?: P): T[] {
    return db.prepare(sql).all(...(bind(params) as [])) as T[];
  },
  run(sql: string, params?: P) {
    return db.prepare(sql).run(...(bind(params) as []));
  },
  tx<T>(fn: () => T): T {
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      db.exec('COMMIT');
      return r;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },
};

export const json = <T = any>(s: any, fallback: T): T => {
  if (s == null || s === '') return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
};

export function audit(userId: string | null, action: string, target?: string, data?: any, ip?: string) {
  q.run('INSERT INTO audit_logs (id,user_id,action,target,data,ip) VALUES (?,?,?,?,?,?)', [uid('al_'), userId, action, target ?? null, data ?? null, ip ?? null]);
}

export function activity(userId: string, kind: string, title: string, opts: { detail?: string; state?: 'running' | 'done' | 'blocked' | 'info'; link?: string; data?: any } = {}) {
  const id = uid('ac_');
  q.run('INSERT INTO activity (id,user_id,kind,title,detail,state,link,data) VALUES (?,?,?,?,?,?,?,?)', [id, userId, kind, title, opts.detail ?? null, opts.state ?? 'done', opts.link ?? null, opts.data ?? null]);
  return id;
}

export function notify(userId: string, kind: string, title: string, body?: string, link?: string) {
  q.run('INSERT INTO notifications (id,user_id,kind,title,body,link) VALUES (?,?,?,?,?,?)', [uid('nt_'), userId, kind, title, body ?? null, link ?? null]);
}
