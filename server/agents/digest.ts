import crypto from 'node:crypto';
import { Hono } from 'hono';
import { q, uid, json } from '../db';
import { env } from '../env';
import { requireAuth, type AuthEnv } from '../auth';
import { JOB_SELECT, rowToJob } from '../engines/jobs';
import { RELEVANT_SCORE } from '../engines/matching';
import { BRAND } from '../../shared/brand';

/**
 * « Le mot du matin » — one short email a day, only when there is something new.
 * No streaks, no guilt: if nothing new, nothing is sent. One-click unsubscribe (signed link + List-Unsubscribe).
 * Provider: Resend (RESEND_API_KEY + EMAIL_FROM). Without it, the email is built and kept for the in-app preview,
 * and its status says plainly that it was not sent.
 */
q.run(`CREATE TABLE IF NOT EXISTS email_digests (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, day TEXT NOT NULL,
  status TEXT NOT NULL, subject TEXT, html TEXT, text TEXT, offers INTEGER NOT NULL DEFAULT 0, provider_id TEXT, error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(user_id, day))`);

export interface DigestSettings { enabled: boolean; hour: number }
const DEFAULTS: DigestSettings = { enabled: true, hour: 8 };

export function getDigestSettings(userId: string): DigestSettings {
  const r = q.get<any>('SELECT data FROM preferences WHERE user_id=?', [userId]);
  return { ...DEFAULTS, ...(json<any>(r?.data, {}).morningEmail || {}) };
}
function saveDigestSettings(userId: string, s: DigestSettings) {
  const r = q.get<any>('SELECT data FROM preferences WHERE user_id=?', [userId]);
  const data = json<any>(r?.data, {});
  data.morningEmail = s;
  q.run("UPDATE preferences SET data=?, updated_at=datetime('now') WHERE user_id=?", [data, userId]);
}

const parisNow = () => {
  const parts = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(new Date());
  const g = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return { day: `${g('year')}-${g('month')}-${g('day')}`, hour: Number(g('hour')) };
};

const sign = (userId: string) => crypto.createHmac('sha256', env.secret).update(`digest-unsub:${userId}`).digest('base64url');
const unsubscribeUrl = (userId: string) => `${env.publicUrl}/api/digest/unsubscribe?u=${encodeURIComponent(userId)}&s=${sign(userId)}`;
const esc = (s: string) => (s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function buildDigest(userId: string) {
  const u = q.get<any>('SELECT id, email, name, locale FROM users WHERE id=?', [userId]);
  if (!u) return null;
  const fr = u.locale !== 'en';
  const first = (q.get<any>('SELECT first_name FROM candidate_profiles WHERE user_id=?', [userId])?.first_name || u.name.split(' ')[0] || '').trim();
  const last = q.get<any>("SELECT MAX(created_at) t FROM email_digests WHERE user_id=? AND status IN ('sent','no_provider')", [userId])?.t;
  const since = last || new Date(Date.now() - 864e5).toISOString().replace('T', ' ').slice(0, 19);
  const rows = q.all<any>(
    `${JOB_SELECT.replace('SELECT j.*', 'SELECT m.score AS match_score, j.*')} JOIN match_results m ON m.job_id=j.id AND m.user_id=?
     WHERE j.status!='expired' AND m.score>=? AND j.created_at > ? AND (j.owner_user_id IS NULL OR j.owner_user_id=?) AND j.is_demo=0
       AND NOT EXISTS (SELECT 1 FROM job_interactions i WHERE i.user_id=? AND i.job_id=j.id)
       AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.user_id=? AND a.job_id=j.id)
     ORDER BY m.score DESC, j.created_at DESC LIMIT 6`,
    [userId, RELEVANT_SCORE, since, userId, userId, userId],
  );
  const offers = rows.map((r) => ({ job: rowToJob(r), score: Math.round(Number(r.match_score)) }));
  const ready = q.get<any>("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='pending_review'", [userId])?.n || 0;
  const blocked = q.get<any>("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='action_required'", [userId])?.n || 0;
  if (!offers.length && !ready && !blocked) return null; // nothing new → no email

  const n = offers.length;
  const subject = fr
    ? n ? `J'ai repéré ${n} offre${n > 1 ? 's' : ''} pour toi` : ready ? `${ready} dossier${ready > 1 ? 's' : ''} t'attend${ready > 1 ? 'ent' : ''}` : 'J\'ai besoin de toi pour un dossier'
    : n ? `I found ${n} offer${n > 1 ? 's' : ''} for you` : ready ? `${ready} dossier${ready > 1 ? 's are' : ' is'} waiting` : 'I need you on a dossier';
  const app = env.publicUrl;
  const offerRows = offers
    .map(({ job, score }) => {
      const meta = [job.location, job.contract === 'apprenticeship' ? (fr ? 'Alternance' : 'Apprenticeship') : job.contract === 'internship' ? (fr ? 'Stage' : 'Internship') : job.contract === 'permanent' ? (fr ? 'CDI' : 'Permanent') : null].filter(Boolean).join(' · ');
      return `<tr><td style="padding:14px 0;border-top:1px solid #E4D8C6">
        <a href="${app}/app/discover" style="text-decoration:none;color:#4A1A0E">
          <div style="font:600 16px/1.3 Arial,Helvetica,sans-serif">${esc(job.title)}</div>
          <div style="font:14px/1.4 Arial,Helvetica,sans-serif;color:#806054;margin-top:2px">${esc(job.company.name.replace(/\s*\((démo|demo)\)$/i, ''))}${meta ? ` · ${esc(meta)}` : ''}</div>
        </a></td>
        <td style="padding:14px 0 14px 12px;border-top:1px solid #E4D8C6;text-align:right;vertical-align:top;font:700 15px Arial,Helvetica,sans-serif;color:#B22E0A;white-space:nowrap">${score}%</td></tr>`;
    })
    .join('');
  const lines = [
    ready ? (fr ? `${ready} dossier${ready > 1 ? 's' : ''} prêt${ready > 1 ? 's' : ''} à envoyer.` : `${ready} dossier${ready > 1 ? 's' : ''} ready to send.`) : '',
    blocked ? (fr ? `${blocked} dossier${blocked > 1 ? 's' : ''} où j'ai besoin de toi.` : `${blocked} dossier${blocked > 1 ? 's' : ''} where I need you.`) : '',
  ].filter(Boolean);
  const hello = fr ? `Bonjour${first ? ` ${esc(first)}` : ''},` : `Hi${first ? ` ${esc(first)}` : ''},`;
  const intro = n ? (fr ? `J'ai repéré ${n} offre${n > 1 ? 's' : ''} qui te ressemble${n > 1 ? 'nt' : ''}.` : `I found ${n} offer${n > 1 ? 's' : ''} that fit you.`) : (fr ? 'Pas de nouvelle offre ce matin, mais tes dossiers avancent.' : 'No new offers this morning, but your dossiers are moving.');
  const html = `<!doctype html><html><body style="margin:0;background:#F7F3EA">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F3EA"><tr><td align="center" style="padding:28px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="padding-bottom:18px"><img src="${app}/icon-192.png" width="40" height="40" alt="" style="vertical-align:middle;border:0"> <span style="font:800 22px Arial,Helvetica,sans-serif;color:#4A1A0E;vertical-align:middle">${esc(BRAND.name.toLowerCase())}</span></td></tr>
<tr><td style="font:15px/1.5 Arial,Helvetica,sans-serif;color:#4A1A0E">${hello}<br>${intro}</td></tr>
${n ? `<tr><td style="padding-top:12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${offerRows}</table></td></tr>` : ''}
${lines.length ? `<tr><td style="padding-top:16px;font:15px/1.5 Arial,Helvetica,sans-serif;color:#4A1A0E">${lines.join('<br>')}</td></tr>` : ''}
<tr><td style="padding:22px 0"><a href="${app}/app/${n ? 'discover' : 'apply'}" style="display:inline-block;background:#D33A0F;color:#F7F3EA;font:700 15px Arial,Helvetica,sans-serif;text-decoration:none;padding:13px 22px;border-radius:999px">${n ? (fr ? 'Voir mes offres' : 'See my offers') : (fr ? 'Voir mes dossiers' : 'See my dossiers')}</a></td></tr>
<tr><td style="font:12px/1.5 Arial,Helvetica,sans-serif;color:#806054;border-top:1px solid #E4D8C6;padding-top:14px">${fr ? 'Rien ne part sans ton feu vert.' : 'Nothing is sent without your go-ahead.'} · <a href="${unsubscribeUrl(userId)}" style="color:#806054">${fr ? 'Ne plus recevoir ce mail' : 'Stop these emails'}</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = [hello.replace(/&amp;/g, '&'), intro, '', ...offers.map(({ job, score }) => `- ${job.title} · ${job.company.name} (${score}%)`), '', ...lines, '', `${app}/app/discover`, '', `${fr ? 'Ne plus recevoir ce mail' : 'Unsubscribe'} : ${unsubscribeUrl(userId)}`].join('\n');
  return { to: u.email as string, subject, html, text, offers: n };
}

async function sendEmail(to: string, subject: string, html: string, text: string, unsub: string) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, html, text, headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }),
    signal: AbortSignal.timeout(20000),
  });
  const body: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`resend_${r.status}${body?.message ? `: ${String(body.message).slice(0, 120)}` : ''}`);
  return body.id as string;
}

export const emailProvider = () => (process.env.RESEND_API_KEY && process.env.EMAIL_FROM ? 'resend' : null);

/** Build + send today's email for one user (idempotent per day). */
export async function runDigest(userId: string, opts: { force?: boolean } = {}) {
  const { day } = parisNow();
  if (!opts.force && q.get('SELECT 1 FROM email_digests WHERE user_id=? AND day=?', [userId, day])) return { skipped: 'already' };
  const d = buildDigest(userId);
  if (!d) {
    q.run('INSERT OR IGNORE INTO email_digests (id,user_id,day,status) VALUES (?,?,?,?)', [uid('ed_'), userId, day, 'nothing_new']);
    return { skipped: 'nothing_new' };
  }
  let status = 'no_provider', providerId: string | null = null, error: string | null = null;
  if (emailProvider()) {
    try { providerId = await sendEmail(d.to, d.subject, d.html, d.text, unsubscribeUrl(userId)); status = 'sent'; }
    catch (e: any) { status = 'failed'; error = String(e.message).slice(0, 300); }
  }
  q.run('INSERT OR REPLACE INTO email_digests (id,user_id,day,status,subject,html,text,offers,provider_id,error) VALUES (?,?,?,?,?,?,?,?,?,?)', [uid('ed_'), userId, day, status, d.subject, d.html, d.text, d.offers, providerId, error]);
  return { status, offers: d.offers };
}

/** Every 10 minutes: users whose Paris time has reached their chosen hour and who haven't had today's email. */
export function startDigestScheduler() {
  const tick = async () => {
    const { day, hour } = parisNow();
    const users = q.all<any>(
      `SELECT p.user_id FROM candidate_profiles p JOIN users u ON u.id=p.user_id
       WHERE p.onboarding_done=1 AND p.agent_paused=0 AND u.is_demo=0
         AND NOT EXISTS (SELECT 1 FROM email_digests d WHERE d.user_id=p.user_id AND d.day=?)`,
      [day],
    );
    for (const u of users) {
      const s = getDigestSettings(u.user_id);
      if (!s.enabled || hour < s.hour) continue;
      await runDigest(u.user_id).catch((e) => console.error('[digest]', e.message));
    }
  };
  setInterval(() => tick().catch(() => {}), 10 * 60_000);
  setTimeout(() => tick().catch(() => {}), 30_000);
}

/* ─────────── Routes ─────────── */
export const digestRoutes = new Hono<AuthEnv>();

digestRoutes.get('/api/digest/settings', requireAuth, (c) => {
  const u = c.get('user');
  const last = q.get<any>('SELECT day, status, subject, offers, error FROM email_digests WHERE user_id=? ORDER BY created_at DESC LIMIT 1', [u.id]);
  return c.json({ ...getDigestSettings(u.id), provider: emailProvider(), email: u.email, last: last || null });
});
digestRoutes.put('/api/digest/settings', requireAuth, async (c) => {
  const u = c.get('user');
  const b = (await c.req.json().catch(() => ({}))) as Partial<DigestSettings>;
  const cur = getDigestSettings(u.id);
  const next = { enabled: typeof b.enabled === 'boolean' ? b.enabled : cur.enabled, hour: Number.isInteger(b.hour) && b.hour! >= 6 && b.hour! <= 11 ? b.hour! : cur.hour };
  saveDigestSettings(u.id, next);
  return c.json(next);
});
/** What the email would look like right now (doesn't send, doesn't record). */
digestRoutes.get('/api/digest/preview', requireAuth, (c) => {
  const d = buildDigest(c.get('user').id);
  if (!d) return c.html('<p style="font-family:Arial;padding:24px;color:#4A1A0E">Rien de neuf pour l\'instant : je n\'enverrais pas de mail ce matin.</p>');
  return c.html(d.html);
});
digestRoutes.post('/api/digest/send-now', requireAuth, async (c) => c.json(await runDigest(c.get('user').id, { force: true })));
digestRoutes.get('/api/digest/unsubscribe', (c) => {
  const { u, s } = c.req.query();
  const ok = !!u && !!s && s.length === sign(u).length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(sign(u)));
  if (!ok) return c.html('<p style="font-family:Arial;padding:24px">Lien invalide.</p>', 400);
  if (q.get('SELECT 1 FROM users WHERE id=?', [u])) saveDigestSettings(u, { ...getDigestSettings(u), enabled: false });
  return c.html('<div style="font-family:Arial;padding:40px;color:#4A1A0E;background:#F7F3EA;min-height:100vh"><h1 style="margin:0 0 8px">C\'est noté.</h1><p>Tu ne recevras plus le mot du matin. Tu peux le réactiver dans ton profil.</p></div>');
});
digestRoutes.post('/api/digest/unsubscribe', (c) => {
  const { u, s } = c.req.query();
  if (u && s && s === sign(u) && q.get('SELECT 1 FROM users WHERE id=?', [u])) saveDigestSettings(u, { ...getDigestSettings(u), enabled: false });
  return c.body(null, 200);
});
