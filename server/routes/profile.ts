import { assertPublicUrl } from '../security/protect';
import { Hono } from 'hono';
import { z } from 'zod';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { q, uid, json, audit, activity } from '../db';
import { requireAuth, destroySession, type AuthEnv } from '../auth';
import { env } from '../env';
import { getPassport, savePassportSections, getPreferences, savePreferences, getWriting, saveWriting, DEFAULT_PREFS } from '../engines/passport';
import { parseCv, parseLinkedInExport, heuristicParse, readLinkedInZip, type CvDraft } from '../engines/cvParse';
import { findIssues, applyIssue } from '../engines/consistency';
import { storeFile } from '../agents/apply/render';
import { boardConnectors, gatedSources, getText } from '../sources/connectors';
import { stripHtml } from '../security/untrusted';
import type { Locale } from '../../shared/types';

export const profileRoutes = new Hono<AuthEnv>();
profileRoutes.use('/api/passport/*', requireAuth);
for (const p of ['/api/passport', '/api/profile/*', '/api/preferences', '/api/preferences/*', '/api/writing', '/api/writing/*', '/api/ats-answers', '/api/ats-answers/*', '/api/import/*', '/api/documents', '/api/documents/:id', '/api/consistency', '/api/consistency/*', '/api/sources', '/api/boards', '/api/boards/*', '/api/privacy/*', '/api/account', '/api/agent/*', '/api/audit', '/api/lumo-settings'])
  profileRoutes.use(p, requireAuth);

const loc = (c: any): Locale => (c.get('user').locale === 'en' ? 'en' : 'fr');
const MAX = 10 * 1024 * 1024;

/* ───────── Passport ───────── */
profileRoutes.get('/api/passport', (c) => c.json(getPassport(c.get('user').id)));

const S = z.string().max(5000).optional();
const passportSchema = z.object({
  profile: z.object({ firstName: S, lastName: S, email: S, phone: S, headline: S, summary: S, city: S, country: S, mobility: S, availability: S, workAuthorization: S, links: z.array(z.object({ label: z.string().max(60), url: z.string().max(500) })).max(12).optional() }).partial().optional(),
  experiences: z.array(z.object({ id: z.string().optional().default(''), title: z.string().max(200), company: z.string().max(200), location: S, start: S, end: S, current: z.boolean().optional(), description: S, achievements: z.array(z.string().max(1000)).max(30).default([]), skills: z.array(z.string().max(80)).max(40).default([]) })).max(40).optional(),
  education: z.array(z.object({ id: z.string().optional().default(''), school: z.string().max(200), degree: S, field: S, start: S, end: S, description: S })).max(20).optional(),
  skills: z.array(z.object({ id: z.string().optional().default(''), name: z.string().max(80), category: z.enum(['hard', 'soft', 'tool']).default('hard'), level: z.number().nullable().optional() })).max(120).optional(),
  languages: z.array(z.object({ id: z.string().optional().default(''), name: z.string().max(60), level: z.string().max(60).default('') })).max(20).optional(),
  items: z.array(z.object({ id: z.string().optional().default(''), kind: z.enum(['certification', 'project', 'publication', 'link']), title: z.string().max(200), org: S, date: S, url: S, description: S })).max(60).optional(),
});

profileRoutes.put('/api/passport', async (c) => {
  const u = c.get('user');
  const body = passportSchema.parse(await c.req.json());
  savePassportSections(u.id, body as any);
  audit(u.id, 'passport.updated', u.id, { sections: Object.keys(body) });
  return c.json(getPassport(u.id));
});

profileRoutes.patch('/api/profile/onboarding', async (c) => {
  const u = c.get('user');
  const b = z.object({ step: z.number().int().min(0).max(10).optional(), goal: z.enum(['internship', 'apprenticeship', 'first_job', 'switch_company', 'grow', 'reconversion', 'explore']).nullable().optional(), done: z.boolean().optional() }).parse(await c.req.json());
  if (b.step !== undefined) q.run('UPDATE candidate_profiles SET onboarding_step=MAX(onboarding_step, ?) WHERE user_id=?', [b.step, u.id]);
  if (b.goal !== undefined) q.run('UPDATE candidate_profiles SET goal=? WHERE user_id=?', [b.goal, u.id]);
  if (b.done) {
    q.run('UPDATE candidate_profiles SET onboarding_done=1 WHERE user_id=?', [u.id]);
    q.run("INSERT OR IGNORE INTO badges (user_id,badge) VALUES (?, 'onboarded')", [u.id]);
  }
  return c.json({ ok: true });
});

/* ───────── Preferences ───────── */
const strArr = z.array(z.string().max(120)).max(60);
profileRoutes.get('/api/preferences', (c) => c.json(getPreferences(c.get('user').id)));
profileRoutes.put('/api/preferences', async (c) => {
  const b = z.object({
    roles: strArr, sectors: strArr, contracts: strArr, seniority: z.string().max(40), locations: strArr, remote: z.enum(['any', 'onsite', 'hybrid', 'remote']), mobility: z.string().max(300),
    salaryMin: z.number().min(0).max(10_000_000).nullable(), salaryCurrency: z.string().max(5), availabilityDate: z.string().max(60), languages: strArr, preferredCompanies: strArr, excludedCompanies: strArr, excludedSectors: strArr,
    companySizes: strArr, environments: strArr, growthSkills: strArr, mandatory: strArr,
  }).partial().parse(await c.req.json());
  return c.json(savePreferences(c.get('user').id, b as any));
});
profileRoutes.post('/api/preferences/reset-learned', (c) => {
  const u = c.get('user');
  q.run("UPDATE preferences SET learned='{}' WHERE user_id=?", [u.id]);
  audit(u.id, 'preferences.learned_reset', u.id);
  return c.json({ ok: true });
});

/* ───────── Writing preferences & memory ───────── */
profileRoutes.get('/api/writing', (c) => c.json(getWriting(c.get('user').id)));
profileRoutes.put('/api/writing', async (c) => {
  const b = z.object({
    style: z.enum(['corporate', 'premium', 'entrepreneurial', 'technical', 'creative', 'academic']), samples: z.array(z.string().max(8000)).max(5),
    cvLength: z.union([z.literal(1), z.literal(2)]), cvTemplate: z.enum(['editorial', 'classic', 'compact']), appLanguage: z.enum(['auto', 'fr', 'en']),
    personalization: z.enum(['light', 'balanced', 'deep']), coverLetter: z.enum(['when_required', 'always', 'never']), vocabAdaptation: z.enum(['low', 'medium', 'high']),
    neverShare: strArr, salaryRule: z.enum(['never', 'if_required', 'always']), allowedDocs: strArr,
  }).partial().parse(await c.req.json());
  return c.json(saveWriting(c.get('user').id, b as any));
});
profileRoutes.post('/api/writing/rules', async (c) => {
  const u = c.get('user');
  const b = z.object({ kind: z.enum(['avoid', 'prefer']), text: z.string().min(1).max(300) }).parse(await c.req.json());
  const w = getWriting(u.id);
  const rules = [...w.rules, { id: uid('wr_'), kind: b.kind, text: b.text.trim(), createdAt: new Date().toISOString() }].slice(-100);
  return c.json(saveWriting(u.id, { rules }));
});
profileRoutes.delete('/api/writing/rules/:id', (c) => {
  const u = c.get('user');
  const w = getWriting(u.id);
  return c.json(saveWriting(u.id, { rules: w.rules.filter((r) => r.id !== c.req.param('id')) }));
});
profileRoutes.post('/api/writing/samples', async (c) => {
  const u = c.get('user');
  const ct = c.req.header('content-type') || '';
  let text = '';
  if (ct.includes('multipart')) {
    const f = (await c.req.parseBody()).file as File;
    if (!(f instanceof File) || f.size > MAX) return c.json({ error: 'invalid_file' }, 400);
    text = await fileToText(f);
  } else text = z.object({ text: z.string().min(40).max(8000) }).parse(await c.req.json()).text;
  if (text.trim().length < 40) return c.json({ error: 'too_short' }, 400);
  const w = getWriting(u.id);
  return c.json(saveWriting(u.id, { samples: [...w.samples, text.trim().slice(0, 8000)].slice(-5) }));
});
profileRoutes.delete('/api/writing/samples/:i', (c) => {
  const u = c.get('user');
  const w = getWriting(u.id);
  const i = Number(c.req.param('i'));
  return c.json(saveWriting(u.id, { samples: w.samples.filter((_, k) => k !== i) }));
});

/* ───────── ATS answers memory ───────── */
profileRoutes.get('/api/ats-answers', (c) => c.json(q.all('SELECT id, question_key AS key, question, answer, validated, updated_at AS updatedAt FROM ats_answers WHERE user_id=? ORDER BY updated_at DESC', [c.get('user').id])));
profileRoutes.put('/api/ats-answers', async (c) => {
  const u = c.get('user');
  const b = z.object({ key: z.string().min(1).max(80), question: z.string().min(1).max(500), answer: z.string().min(1).max(4000) }).parse(await c.req.json());
  q.run(`INSERT INTO ats_answers (id,user_id,question_key,question,answer,validated) VALUES (?,?,?,?,?,1)
         ON CONFLICT(user_id,question_key) DO UPDATE SET question=excluded.question, answer=excluded.answer, validated=1, updated_at=datetime('now')`, [uid('qa_'), u.id, b.key, b.question, b.answer]);
  return c.json({ ok: true });
});
profileRoutes.delete('/api/ats-answers/:id', (c) => {
  q.run('DELETE FROM ats_answers WHERE id=? AND user_id=?', [c.req.param('id'), c.get('user').id]);
  return c.json({ ok: true });
});

/* ───────── Imports ───────── */
function sniff(buf: Buffer): 'pdf' | 'docx' | 'png' | 'jpg' | 'zip' | 'text' | null {
  if (buf.subarray(0, 4).toString() === '%PDF') return 'pdf';
  if (buf[0] === 0x89 && buf.subarray(1, 4).toString() === 'PNG') return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'jpg';
  if (buf[0] === 0x50 && buf[1] === 0x4b) return buf.includes(Buffer.from('word/')) ? 'docx' : 'zip';
  if (!buf.subarray(0, 2000).some((b) => b === 0)) return 'text';
  return null;
}
async function fileToText(f: File): Promise<string> {
  const buf = Buffer.from(await f.arrayBuffer());
  const kind = sniff(buf);
  if (kind === 'pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: true });
    return Array.isArray(text) ? text.join('\n') : text;
  }
  if (kind === 'docx') {
    const mammoth = await import('mammoth');
    return (await (mammoth as any).extractRawText({ buffer: buf })).value as string;
  }
  if (kind === 'text') return buf.toString('utf8');
  throw new Error('unsupported_file');
}

/** PDF text from unpdf comes with few line breaks — re-insert breaks before headings, dates and bullets. */
function reflow(t: string) {
  if (t.split('\n').length > 15) return t;
  return t
    .replace(/\s+([•▪●◦])\s*/g, '\n$1 ')
    .replace(/\s+((?:EXP[ÉE]RIENCES?|FORMATIONS?|COMP[ÉE]TENCES|LANGUES|PROJETS|CERTIFICATIONS|EXPERIENCE|EDUCATION|SKILLS|LANGUAGES|PROJECTS|PROFIL|SUMMARY)\b[A-ZÉ ]*)\s+/g, '\n$1\n');
}

function storeImport(userId: string, kind: 'cv_master_file' | 'linkedin_import', title: string, buf: Buffer | null, ext: string, mime: string, draft: CvDraft) {
  let doc = q.get<any>('SELECT id FROM documents WHERE user_id=? AND kind=?', [userId, kind]);
  if (!doc) {
    doc = { id: uid('dc_') };
    q.run('INSERT INTO documents (id,user_id,kind,title) VALUES (?,?,?,?)', [doc.id, userId, kind, title]);
  }
  const v = (q.get<any>('SELECT MAX(version) m FROM document_versions WHERE document_id=?', [doc.id])?.m || 0) + 1;
  const vid = uid('dv_');
  const stored = buf ? storeFile(userId, buf, ext) : null;
  const content = JSON.stringify({ draft, importedAt: new Date().toISOString() });
  q.run('INSERT INTO document_versions (id,document_id,version,content,file_path,mime,size,sha256,source,note) VALUES (?,?,?,?,?,?,?,?,?,?)', [
    vid, doc.id, v, content, stored?.path ?? null, mime, buf?.length ?? content.length, stored?.sha ?? crypto.createHash('sha256').update(content).digest('hex'), 'import', title,
  ]);
  q.run('UPDATE documents SET current_version_id=?, title=? WHERE id=?', [vid, title, doc.id]);
  return vid;
}

profileRoutes.post('/api/import/cv', async (c) => {
  const u = c.get('user');
  const body = await c.req.parseBody();
  const f = body.file;
  if (!(f instanceof File)) return c.json({ error: 'no_file' }, 400);
  if (f.size > MAX) return c.json({ error: 'too_large' }, 413);
  const buf = Buffer.from(await f.arrayBuffer());
  const kind = sniff(buf);
  if (kind !== 'pdf' && kind !== 'docx') return c.json({ error: 'unsupported_file' }, 415);
  let text = '';
  try {
    text = reflow(await fileToText(f));
  } catch {
    return c.json({ error: 'unreadable' }, 422);
  }
  if (text.trim().length < 60) return c.json({ error: 'no_text', hint: 'scanned_pdf' }, 422);
  const draft = await parseCv(text);
  storeImport(u.id, 'cv_master_file', f.name.slice(0, 120) || 'CV', buf, kind, kind === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', draft);
  audit(u.id, 'import.cv', undefined, { size: f.size, engine: draft.engine });
  activity(u.id, 'import', loc(c) === 'fr' ? 'CV importé et analysé' : 'CV imported and analysed', { detail: `${draft.experiences.length} exp. · ${draft.skills.length} comp.` });
  return c.json({ draft, chars: text.length });
});

profileRoutes.post('/api/import/text', async (c) => {
  const u = c.get('user');
  const b = z.object({ text: z.string().min(60).max(60000) }).parse(await c.req.json());
  const draft = await parseCv(b.text);
  storeImport(u.id, 'cv_master_file', 'CV (texte collé)', null, 'txt', 'text/plain', draft);
  return c.json({ draft });
});

profileRoutes.post('/api/import/linkedin', async (c) => {
  const u = c.get('user');
  const ct = c.req.header('content-type') || '';
  let draft: CvDraft;
  if (ct.includes('multipart')) {
    const body = await c.req.parseBody({ all: true });
    const raw = body.files ?? body.file;
    const list = (Array.isArray(raw) ? raw : [raw]).filter((x): x is File => x instanceof File);
    if (!list.length) return c.json({ error: 'no_file' }, 400);
    const files: Record<string, string> = {};
    for (const f of list) {
      const isZip = /\.zip$/i.test(f.name);
      // The full LinkedIn export can be large (it may contain media); we only read its CSVs.
      if (f.size > (isZip ? 60 * 1024 * 1024 : MAX)) return c.json({ error: 'too_large' }, 413);
      const buf = Buffer.from(await f.arrayBuffer());
      if (sniff(buf) === 'zip') {
        try {
          Object.assign(files, readLinkedInZip(buf));
        } catch {
          return c.json({ error: 'bad_zip' }, 415);
        }
        continue;
      }
      if (sniff(buf) !== 'text') return c.json({ error: 'unsupported_file' }, 415);
      files[f.name] = buf.toString('utf8');
    }
    if (!Object.keys(files).some((k) => /Positions\.csv$|Profile\.csv$/i.test(k))) return c.json({ error: 'no_linkedin_files' }, 422);
    draft = parseLinkedInExport(files);
  } else {
    const b = z.object({ text: z.string().min(60).max(60000) }).parse(await c.req.json());
    draft = await parseCv(b.text);
  }
  storeImport(u.id, 'linkedin_import', 'Données LinkedIn', null, 'json', 'application/json', draft);
  audit(u.id, 'import.linkedin', undefined, { experiences: draft.experiences.length });
  return c.json({ draft });
});

profileRoutes.post('/api/import/portfolio', async (c) => {
  const u = c.get('user');
  const b = z.object({ url: z.string().url().max(500) }).parse(await c.req.json());
  const url = await assertPublicUrl(b.url).catch(() => null);
  if (!url) return c.json({ error: 'invalid_url' }, 400);
  if (!/^https?:$/.test(url.protocol) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(url.hostname)) return c.json({ error: 'invalid_url' }, 400);
  let title = url.hostname.replace(/^www\./, '');
  let description = '';
  try {
    const { html } = await getText(url.toString(), 8000);
    title = stripHtml(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').slice(0, 120) || title;
    description = stripHtml(html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)/i)?.[1] || '').slice(0, 300);
  } catch {}
  const p = getPassport(u.id);
  if (!p.profile.links.some((l) => l.url === url.toString())) savePassportSections(u.id, { profile: { ...p.profile, links: [...p.profile.links, { label: 'Portfolio', url: url.toString() }] } as any });
  return c.json({ url: url.toString(), title, description });
});

/* ───────── Documents vault ───────── */
const SYSTEM_KINDS = ['cv_sent', 'letter_sent', 'other'];
profileRoutes.get('/api/documents', (c) => {
  const u = c.get('user');
  const rows = q.all<any>(
    `SELECT d.id, d.kind, d.title, d.application_id AS applicationId, d.created_at AS createdAt, d.current_version_id AS currentVersionId,
            (SELECT COUNT(*) FROM document_versions v WHERE v.document_id=d.id) AS versions,
            cv.version AS currentVersion, cv.source, cv.mime, cv.size, cv.created_at AS updatedAt, (cv.file_path IS NOT NULL) AS hasFile
     FROM documents d LEFT JOIN document_versions cv ON cv.id=d.current_version_id WHERE d.user_id=? ORDER BY cv.created_at DESC`,
    [u.id],
  );
  const history = (id: string) => q.all<any>('SELECT id, version, source, note, created_at AS createdAt, (file_path IS NOT NULL) AS hasFile, (content IS NOT NULL) AS hasContent FROM document_versions WHERE document_id=? ORDER BY version DESC', [id]);
  return c.json(rows.map((r) => ({ ...r, hasFile: !!r.hasFile, locked: !!r.applicationId && SYSTEM_KINDS.includes(r.kind), history: history(r.id).map((h) => ({ ...h, hasFile: !!h.hasFile, hasContent: !!h.hasContent })) })));
});

profileRoutes.post('/api/documents', async (c) => {
  const u = c.get('user');
  const body = await c.req.parseBody();
  const f = body.file;
  const kind = String(body.kind || 'other');
  if (!['diploma', 'certification', 'portfolio', 'other_upload'].includes(kind)) return c.json({ error: 'invalid_kind' }, 400);
  if (!(f instanceof File)) return c.json({ error: 'no_file' }, 400);
  if (f.size > MAX) return c.json({ error: 'too_large' }, 413);
  const buf = Buffer.from(await f.arrayBuffer());
  const t = sniff(buf);
  const mimes: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  if (!t || !mimes[t]) return c.json({ error: 'unsupported_file' }, 415);
  const id = uid('dc_');
  const title = String(body.title || f.name).slice(0, 120);
  q.run('INSERT INTO documents (id,user_id,kind,title) VALUES (?,?,?,?)', [id, u.id, kind, title]);
  const stored = storeFile(u.id, buf, t);
  const vid = uid('dv_');
  q.run('INSERT INTO document_versions (id,document_id,version,file_path,mime,size,sha256,source) VALUES (?,?,?,?,?,?,?,?)', [vid, id, 1, stored.path, mimes[t], buf.length, stored.sha, 'user']);
  q.run('UPDATE documents SET current_version_id=? WHERE id=?', [vid, id]);
  audit(u.id, 'document.uploaded', id, { kind, size: buf.length });
  return c.json({ id });
});

profileRoutes.delete('/api/documents/:id', (c) => {
  const u = c.get('user');
  const d = q.get<any>('SELECT * FROM documents WHERE id=? AND user_id=?', [c.req.param('id'), u.id]);
  if (!d) return c.json({ error: 'not_found' }, 404);
  if (d.application_id && (SYSTEM_KINDS.includes(d.kind) || q.get('SELECT 1 FROM submissions WHERE application_id=?', [d.application_id]))) return c.json({ error: 'locked_sent_record' }, 409);
  if (['cv_tailored', 'cover_letter'].includes(d.kind) && d.application_id) return c.json({ error: 'linked_to_application' }, 409);
  const files = q.all<any>('SELECT file_path FROM document_versions WHERE document_id=? AND file_path IS NOT NULL', [d.id]);
  q.run('DELETE FROM documents WHERE id=?', [d.id]);
  for (const f of files) {
    const still = q.get('SELECT 1 FROM document_versions WHERE file_path=?', [f.file_path]);
    if (!still) try { fs.unlinkSync(f.file_path); } catch {}
  }
  audit(u.id, 'document.deleted', d.id, { kind: d.kind });
  return c.json({ ok: true });
});

/* ───────── Consistency ───────── */
profileRoutes.get('/api/consistency', (c) => {
  const u = c.get('user');
  const issues = findIssues(u.id, loc(c));
  const has = (k: string) => !!q.get('SELECT 1 FROM documents WHERE user_id=? AND kind=?', [u.id, k]);
  return c.json({ issues, sources: { cv: has('cv_master_file'), linkedin: has('linkedin_import') }, linkedinWrite: false });
});
profileRoutes.post('/api/consistency/apply', async (c) => {
  const u = c.get('user');
  const { issueId } = z.object({ issueId: z.string() }).parse(await c.req.json());
  const issue = findIssues(u.id, loc(c)).find((i) => i.id === issueId);
  if (!issue) return c.json({ error: 'not_found' }, 404);
  if (!issue.applicable) return c.json({ error: 'not_applicable' }, 409);
  applyIssue(u.id, issue);
  audit(u.id, 'consistency.applied', issue.id, { kind: issue.kind });
  return c.json({ ok: true, passport: getPassport(u.id) });
});

/* ───────── Sources & boards ───────── */
profileRoutes.get('/api/sources', (c) => {
  const official = Object.values(boardConnectors).map((s) => ({ id: s.id, label: s.label, enabled: s.enabled, kind: 'public_api' }));
  const gated = gatedSources.map((s) => ({ id: s.id, label: s.label, enabled: s.enabled, requires: s.requires, kind: 'gated' }));
  return c.json({ official, gated, urlImport: true });
});
profileRoutes.get('/api/boards', (c) => {
  const u = c.get('user');
  const rows = q.all<any>('SELECT id, user_id AS userId, ats, token, company_name AS company, enabled, last_run_at AS lastRunAt, last_result AS lastResult FROM scout_boards WHERE user_id IS NULL OR user_id=? ORDER BY user_id IS NULL, company_name', [u.id]);
  return c.json(rows.map((r) => ({ ...r, enabled: !!r.enabled, mine: r.userId === u.id, platform: !r.userId, lastResult: json(r.lastResult, null) })));
});
profileRoutes.post('/api/boards', async (c) => {
  const u = c.get('user');
  const b = z.object({ ats: z.enum(['greenhouse', 'lever', 'ashby']), token: z.string().min(1).max(80).regex(/^[\w.-]+$/), company: z.string().min(1).max(120) }).parse(await c.req.json());
  if (q.get('SELECT 1 FROM scout_boards WHERE ats=? AND token=? AND (user_id IS NULL OR user_id=?)', [b.ats, b.token, u.id])) return c.json({ error: 'exists' }, 409);
  let count = 0;
  try {
    count = (await boardConnectors[b.ats].fetchBoard!(b.token, b.company)).length;
  } catch {
    return c.json({ error: 'board_not_found' }, 422);
  }
  const id = uid('sb_');
  q.run('INSERT INTO scout_boards (id,user_id,ats,token,company_name,last_result) VALUES (?,?,?,?,?,?)', [id, u.id, b.ats, b.token, b.company, { ok: true, count, validated: true }]);
  audit(u.id, 'board.added', id, b);
  return c.json({ id, count });
});
profileRoutes.post('/api/boards/:id/toggle', (c) => {
  const u = c.get('user');
  const r = q.get<any>('SELECT * FROM scout_boards WHERE id=? AND user_id=?', [c.req.param('id'), u.id]);
  if (!r) return c.json({ error: 'not_found' }, 404);
  q.run('UPDATE scout_boards SET enabled=? WHERE id=?', [r.enabled ? 0 : 1, r.id]);
  return c.json({ enabled: !r.enabled });
});
profileRoutes.delete('/api/boards/:id', (c) => {
  q.run('DELETE FROM scout_boards WHERE id=? AND user_id=?', [c.req.param('id'), c.get('user').id]);
  return c.json({ ok: true });
});

/* ───────── Privacy & agent ───────── */
function shares(userId: string) {
  return q.all<any>(
    `SELECT s.id, s.created_at AS at, s.connector, s.destination, s.payload_manifest AS manifest, c.name AS company, j.title, j.is_demo AS isDemo, a.id AS applicationId
     FROM submissions s JOIN applications a ON a.id=s.application_id JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE a.user_id=? ORDER BY s.created_at DESC`,
    [userId],
  ).map((r) => ({ ...r, isDemo: !!r.isDemo, manifest: json(r.manifest, {}) }));
}
profileRoutes.get('/api/privacy/shares', (c) => c.json(shares(c.get('user').id)));
profileRoutes.get('/api/audit', (c) => c.json(q.all('SELECT id, action, target, data, created_at AS at FROM audit_logs WHERE user_id=? ORDER BY created_at DESC LIMIT 100', [c.get('user').id]).map((r: any) => ({ ...r, data: json(r.data, null) }))));

profileRoutes.get('/api/privacy/export', (c) => {
  const u = c.get('user');
  const all = (sql: string) => q.all<any>(sql, [u.id]);
  const data = {
    exportedAt: new Date().toISOString(),
    account: q.get<any>('SELECT id,email,name,locale,theme,created_at FROM users WHERE id=?', [u.id]),
    passport: getPassport(u.id),
    preferences: getPreferences(u.id),
    learnedPreferences: json(q.get<any>('SELECT learned FROM preferences WHERE user_id=?', [u.id])?.learned, {}),
    writing: getWriting(u.id),
    atsAnswers: all('SELECT question_key, question, answer, updated_at FROM ats_answers WHERE user_id=?'),
    documents: all('SELECT d.id, d.kind, d.title, d.created_at, v.version, v.sha256, v.source FROM documents d JOIN document_versions v ON v.document_id=d.id WHERE d.user_id=?'),
    applications: all('SELECT a.id, a.status, a.created_at, a.submitted_at, a.channel, j.title, j.apply_url FROM applications a JOIN jobs j ON j.id=a.job_id WHERE a.user_id=?'),
    applicationEvents: all('SELECT e.* FROM application_events e JOIN applications a ON a.id=e.application_id WHERE a.user_id=?'),
    authorizations: all('SELECT id, application_id, dossier_hash, manifest, authorized_at, revoked_at, consumed_at FROM application_authorizations WHERE user_id=?'),
    sentTo: shares(u.id),
    jobInteractions: all('SELECT job_id, action, reason, created_at FROM job_interactions WHERE user_id=?'),
    emails: all('SELECT sender, subject, received_at, classification, summary FROM emails WHERE user_id=?'),
    interviews: all('SELECT * FROM interviews WHERE user_id=?'),
    notifications: all('SELECT kind, title, body, created_at FROM notifications WHERE user_id=?'),
    auditLog: all('SELECT action, target, data, created_at FROM audit_logs WHERE user_id=?'),
  };
  audit(u.id, 'privacy.export', u.id);
  return c.body(JSON.stringify(data, null, 2), 200, { 'content-type': 'application/json', 'content-disposition': `attachment; filename="lumo-export-${new Date().toISOString().slice(0, 10)}.json"`, 'cache-control': 'no-store' });
});

profileRoutes.delete('/api/account', async (c) => {
  const u = c.get('user');
  const b = z.object({ confirm: z.literal('DELETE') }).safeParse(await c.req.json().catch(() => ({})));
  if (!b.success) return c.json({ error: 'confirm_required' }, 400);
  q.tx(() => {
    q.run('DELETE FROM agent_tasks WHERE user_id=?', [u.id]);
    q.run('DELETE FROM submissions WHERE application_id IN (SELECT id FROM applications WHERE user_id=?)', [u.id]);
    q.run('DELETE FROM application_authorizations WHERE user_id=?', [u.id]);
    q.run('DELETE FROM applications WHERE user_id=?', [u.id]);
    q.run('DELETE FROM audit_logs WHERE user_id=?', [u.id]);
    q.run('DELETE FROM users WHERE id=?', [u.id]);
    q.run('DELETE FROM jobs WHERE owner_user_id=? AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.job_id=jobs.id)', [u.id]);
  });
  const dir = path.join(env.filesDir, u.id);
  if (dir.startsWith(env.filesDir + path.sep)) fs.rmSync(dir, { recursive: true, force: true });
  audit(null, 'account.deleted', undefined, { at: new Date().toISOString() });
  destroySession(c);
  return c.json({ ok: true });
});

profileRoutes.post('/api/agent/pause', async (c) => {
  const u = c.get('user');
  const { paused } = z.object({ paused: z.boolean() }).parse(await c.req.json());
  q.run('UPDATE candidate_profiles SET agent_paused=? WHERE user_id=?', [paused, u.id]);
  audit(u.id, paused ? 'agent.paused' : 'agent.resumed', u.id);
  activity(u.id, 'agent', paused ? (loc(c) === 'fr' ? 'Agent mis en pause' : 'Agent paused') : loc(c) === 'fr' ? 'Agent relancé' : 'Agent resumed', { state: 'info' });
  return c.json({ paused });
});

export { DEFAULT_PREFS, heuristicParse };


/* ───────── Lumo's manner (how chatty the companion is) ─────────
   Stored alongside writing preferences, outside the shared WritingPrefs type. */
profileRoutes.get('/api/lumo-settings', (c) => {
  const u = c.get('user');
  const r = q.get<any>('SELECT data FROM writing_preferences WHERE user_id=?', [u.id]);
  const d = json<any>(r?.data, {});
  return c.json({ chatty: d.lumoChatty === 'bavard' ? 'bavard' : 'discret' });
});
profileRoutes.put('/api/lumo-settings', async (c) => {
  const u = c.get('user');
  const b = z.object({ chatty: z.enum(['discret', 'bavard']) }).parse(await c.req.json());
  const r = q.get<any>('SELECT data FROM writing_preferences WHERE user_id=?', [u.id]);
  const d = { ...json<any>(r?.data, {}), lumoChatty: b.chatty };
  q.run("UPDATE writing_preferences SET data=?, updated_at=datetime('now') WHERE user_id=?", [d, u.id]);
  return c.json({ chatty: b.chatty });
});

/* ───────── Connections (third-party access the user granted) ───────── */
profileRoutes.get('/api/privacy/connections', (c) => {
  const u = c.get('user');
  const rows = q.all<any>('SELECT id, provider, status, scopes, created_at, revoked_at FROM email_connections WHERE user_id=? ORDER BY created_at DESC', [u.id]);
  return c.json(rows.map((r) => ({ id: r.id, provider: r.provider, status: r.revoked_at ? 'revoked' : r.status, scopes: r.scopes, createdAt: r.created_at, revokedAt: r.revoked_at })));
});
profileRoutes.post('/api/privacy/connections/:id/revoke', (c) => {
  const u = c.get('user');
  const r = q.get<any>('SELECT id FROM email_connections WHERE id=? AND user_id=?', [c.req.param('id'), u.id]);
  if (!r) return c.json({ error: 'not_found' }, 404);
  q.run("UPDATE email_connections SET revoked_at=datetime('now'), status='revoked' WHERE id=?", [r.id]);
  audit(u.id, 'connection.revoked', r.id);
  return c.json({ ok: true });
});
