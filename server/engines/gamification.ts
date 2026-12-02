/**
 * Gamification — useful, calm, never volume-based. No leaderboards, no streak guilt.
 * Everything is derived from real events; estimates are labelled as such with their formula.
 */
import { RELEVANT_SCORE } from './matching';
import { q, json } from '../db';
import { getPassport } from './passport';
import { titleFamily } from './ontology';

export const TIME_FORMULA = { perDossier: 25, perSubmission: 10, perScreened: 3 };

const firstAt = (sql: string, params: any[]) => (q.get<any>(sql, params)?.at as string | undefined) || null;

export function awardBadges(userId: string) {
  const award = (b: string) => q.run('INSERT OR IGNORE INTO badges (user_id,badge) VALUES (?,?)', [userId, b]);
  const p = getPassport(userId);
  if (p.completeness.score >= 80) award('profile_ready');
  const ev = (statuses: string[]) => !!q.get(`SELECT 1 FROM application_events e JOIN applications a ON a.id=e.application_id WHERE a.user_id=? AND e.to_status IN (${statuses.map(() => '?').join(',')}) LIMIT 1`, [userId, ...statuses]);
  if (ev(['pending_review'])) award('first_tailored');
  if (ev(['sent_confirmed', 'sent_declared'])) award('first_sent');
  if (ev(['interview', 'assessment', 'rejected', 'offer'])) award('first_response');
  if (q.get('SELECT 1 FROM interviews WHERE user_id=?', [userId])) award('first_interview');
  if (ev(['offer'])) award('offer');
  const liked = q.all<any>("SELECT DISTINCT j.title FROM job_interactions i JOIN jobs j ON j.id=i.job_id WHERE i.user_id=? AND i.action IN ('like','save')", [userId]);
  if (new Set(liked.map((l) => titleFamily(l.title) || 'other')).size >= 3) award('explorer');
  // Curator: reviewed a tailored CV change by change (accepted or rejected at least 3 suggestions).
  const docs = q.all<any>("SELECT v.content FROM documents d JOIN document_versions v ON v.id=d.current_version_id WHERE d.user_id=? AND d.kind='cv_tailored'", [userId]);
  if (docs.some((d) => (json<any>(d.content, {}).changes || []).filter((c: any) => c.status !== 'pending').length >= 3)) award('curator');
  if (q.get('SELECT 1 FROM interviews WHERE user_id=? AND practice != \'[]\'', [userId])) award('rehearsed');
}

export const BADGES = ['profile_ready', 'first_tailored', 'first_sent', 'first_response', 'explorer', 'curator', 'first_interview', 'rehearsed', 'offer'] as const;

export function progress(userId: string) {
  awardBadges(userId);
  const p = getPassport(userId);
  const earned = new Map(q.all<any>('SELECT badge, earned_at FROM badges WHERE user_id=?', [userId]).map((b) => [b.badge, b.earned_at]));
  const evAt = (statuses: string[]) => firstAt(`SELECT MIN(e.created_at) at FROM application_events e JOIN applications a ON a.id=e.application_id WHERE a.user_id=? AND e.to_status IN (${statuses.map(() => '?').join(',')})`, [userId, ...statuses]);

  const milestones = [
    { key: 'profile', at: earned.get('profile_ready') || null, progress: p.completeness.score },
    { key: 'first_tailored', at: evAt(['pending_review']) },
    { key: 'first_sent', at: evAt(['sent_confirmed', 'sent_declared']) },
    { key: 'first_response', at: evAt(['interview', 'assessment', 'rejected', 'offer']) },
    { key: 'first_interview', at: firstAt('SELECT MIN(created_at) at FROM interviews WHERE user_id=?', [userId]) },
    { key: 'goal', at: evAt(['offer']) },
  ];

  const missions: { key: string; link: string; meta?: Record<string, string | number> }[] = [];
  if (p.completeness.score < 100) missions.push({ key: 'complete_profile', link: '/app/profile', meta: { missing: p.completeness.missing.length } });
  if (p.experiences.some((e) => e.achievements.length < 2)) missions.push({ key: 'add_achievement', link: '/app/profile' });
  const review = q.get<any>("SELECT a.id, c.name company FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE a.user_id=? AND a.status='pending_review' ORDER BY a.updated_at DESC LIMIT 1", [userId]);
  if (review) missions.push({ key: 'improve_cv', link: `/app/apply/${review.id}`, meta: { company: review.company } });
  const recentFams = new Set(
    q.all<any>("SELECT j.title FROM job_interactions i JOIN jobs j ON j.id=i.job_id WHERE i.user_id=? AND i.action IN ('like','save') AND i.created_at > datetime('now','-7 days')", [userId]).map((r) => titleFamily(r.title) || 'other'),
  );
  if (recentFams.size < 2) missions.push({ key: 'explore_sector', link: '/app/discover' });
  const iv = q.get<any>("SELECT i.id, c.name company FROM interviews i JOIN applications a ON a.id=i.application_id JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE i.user_id=? AND i.practice='[]' AND (i.scheduled_at IS NULL OR i.scheduled_at > datetime('now')) LIMIT 1", [userId]);
  if (iv) missions.push({ key: 'prepare_interview', link: `/app/interviews/${iv.id}`, meta: { company: iv.company } });
  const saved = new Set(q.all<any>('SELECT question_key FROM ats_answers WHERE user_id=?', [userId]).map((r) => r.question_key));
  if (!saved.has('salary_expectations') || (!p.profile.workAuthorization && !saved.has('work_authorization'))) missions.push({ key: 'answer_question', link: '/app/profile' });
  const upd = q.get<any>('SELECT updated_at FROM candidate_profiles WHERE user_id=?', [userId])?.updated_at;
  if (p.profile.availability && upd && Date.now() - new Date(upd.replace(' ', 'T') + 'Z').getTime() > 30 * 864e5) missions.push({ key: 'refresh_availability', link: '/app/profile' });
  if (!p.profile.availability) missions.push({ key: 'refresh_availability', link: '/app/profile' });

  return {
    completeness: p.completeness,
    milestones,
    missions: missions.slice(0, 3), // a few useful things, never a to-do list
    badges: BADGES.map((b) => ({ key: b, earnedAt: earned.get(b) || null })),
  };
}

/* ───────── Weekly recap ───────── */

export function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
export function weekRange(week: string) {
  const m = week.match(/^(\d{4})-W(\d{2})$/);
  if (!m) throw new Error('bad_week');
  const y = +m[1], w = +m[2];
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() || 7) - 1) + (w - 1) * 7);
  const end = new Date(monday);
  end.setUTCDate(monday.getUTCDate() + 7);
  const f = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');
  return { start: f(monday), end: f(end), startIso: monday.toISOString(), endIso: end.toISOString() };
}

export function recap(userId: string, week: string) {
  const { start, end, startIso, endIso } = weekRange(week);
  const inWeek = (col: string) => `${col} >= ? AND ${col} < ?`;
  const n = (sql: string, extra: any[] = []) => q.get<any>(sql, [userId, ...extra, start, end])?.n || 0;
  // created_at uses sqlite datetime('now') format "YYYY-MM-DD HH:MM:SS"
  const discovered = n(`SELECT COUNT(DISTINCT i.job_id) n FROM job_interactions i JOIN match_results m ON m.user_id=i.user_id AND m.job_id=i.job_id WHERE i.user_id=? AND m.score>=${RELEVANT_SCORE} AND ${inWeek('i.created_at')}`);
  const screened = n(`SELECT COUNT(DISTINCT i.job_id) n FROM job_interactions i WHERE i.user_id=? AND i.action IN ('like','pass','save') AND ${inWeek('i.created_at')}`);
  const evCount = (statuses: string[]) => n(`SELECT COUNT(DISTINCT e.application_id) n FROM application_events e JOIN applications a ON a.id=e.application_id WHERE a.user_id=? AND e.to_status IN (${statuses.map(() => '?').join(',')}) AND ${inWeek('e.created_at')}`, statuses);
  const prepared = evCount(['pending_review']);
  const sentConfirmed = evCount(['sent_confirmed']);
  const sentDeclared = evCount(['sent_declared']);
  const responses = evCount(['interview', 'assessment', 'rejected', 'offer']);
  const interviews = n(`SELECT COUNT(*) n FROM interviews WHERE user_id=? AND ${inWeek('created_at')}`);
  const fams = q.all<any>(`SELECT DISTINCT j.title FROM job_interactions i JOIN jobs j ON j.id=i.job_id WHERE i.user_id=? AND i.action IN ('like','save') AND ${inWeek('i.created_at')}`, [userId, start, end]);
  const sectors = [...new Set(fams.map((f) => titleFamily(f.title)).filter(Boolean))] as string[];
  const minutes = prepared * TIME_FORMULA.perDossier + (sentConfirmed + sentDeclared) * TIME_FORMULA.perSubmission + screened * TIME_FORMULA.perScreened;
  const next: { key: string; link: string }[] = [];
  const toReview = q.get<any>("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='pending_review'", [userId])?.n || 0;
  const blocked = q.get<any>("SELECT COUNT(*) n FROM applications WHERE user_id=? AND status='action_required'", [userId])?.n || 0;
  if (blocked) next.push({ key: 'unblock', link: '/app/activity' });
  if (toReview) next.push({ key: 'review', link: '/app/apply' });
  const iv = q.get<any>("SELECT id FROM interviews WHERE user_id=? AND (scheduled_at IS NULL OR scheduled_at > datetime('now')) LIMIT 1", [userId]);
  if (iv) next.push({ key: 'interview', link: `/app/interviews/${iv.id}` });
  next.push({ key: 'discover', link: '/app/discover' });
  return {
    week, start: startIso, end: endIso,
    discovered, screened, prepared, sentConfirmed, sentDeclared, responses, interviews, sectors,
    timeSaved: { minutes, estimate: true, formula: TIME_FORMULA },
    // A week without activity is a pause, not a failure.
    quiet: screened + prepared + sentConfirmed + sentDeclared + responses + interviews === 0,
    next: next.slice(0, 3),
  };
}

export function recapHistory(userId: string, weeks = 8) {
  const out = [];
  const d = new Date();
  for (let i = weeks - 1; i >= 0; i--) {
    const w = isoWeek(new Date(d.getTime() - i * 7 * 864e5));
    const r = recap(userId, w);
    out.push({ week: w, prepared: r.prepared, sent: r.sentConfirmed + r.sentDeclared, responses: r.responses, interviews: r.interviews, minutes: r.timeSaved.minutes });
  }
  return out;
}
