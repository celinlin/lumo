import { Hono } from 'hono';
import fs from 'node:fs';
import { q, json, audit } from '../db';
import { verifyFileSig, signFileUrl } from '../security/signedUrl';
import { requireAuth, type AuthEnv } from '../auth';
import { resolveCv, type CvDocument } from '../../shared/cv';
import { cvPdf, cvDocx, letterPdf, letterDocx } from '../agents/apply/render';
import { getProfile } from '../engines/passport';

export const filesRoutes = new Hono<AuthEnv>();

/** Private file delivery through short-lived signed URLs only. */
filesRoutes.get('/files/:versionId', (c) => {
  const { u, e, s, dl } = c.req.query();
  const vid = c.req.param('versionId');
  if (!verifyFileSig(vid, u, e, s)) return c.text('Link expired', 403);
  const v = q.get<any>('SELECT v.*, d.user_id, d.title FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=?', [vid]);
  if (!v || v.user_id !== u || !v.file_path || !fs.existsSync(v.file_path)) return c.text('Not found', 404);
  const buf = fs.readFileSync(v.file_path);
  const ext = v.mime === 'application/pdf' ? 'pdf' : v.mime === 'image/png' ? 'png' : v.mime?.includes('word') ? 'docx' : 'bin';
  return c.body(new Uint8Array(buf), 200, {
    'content-type': v.mime || 'application/octet-stream',
    'cache-control': 'private, no-store',
    'content-disposition': `${dl ? 'attachment' : 'inline'}; filename="${(v.title || 'document').replace(/[^\w .-]/g, '_')}.${ext}"`,
  });
});

/** Ask for a fresh signed URL for one of my document versions. */
filesRoutes.get('/api/documents/versions/:versionId/url', requireAuth, (c) => {
  const user = c.get('user');
  const v = q.get<any>('SELECT v.id FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=? AND d.user_id=?', [c.req.param('versionId'), user.id]);
  if (!v) return c.json({ error: 'not_found' }, 404);
  return c.json({ url: signFileUrl(v.id, user.id, 300, c.req.query('download') === '1') });
});

/** Export a structured CV / letter version as PDF or DOCX. */
filesRoutes.get('/api/documents/versions/:versionId/export', requireAuth, async (c) => {
  const user = c.get('user');
  const format = c.req.query('format') === 'docx' ? 'docx' : 'pdf';
  const v = q.get<any>('SELECT v.*, d.kind, d.title FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=? AND d.user_id=?', [c.req.param('versionId'), user.id]);
  if (!v || !v.content) return c.json({ error: 'not_found' }, 404);
  const content = json<any>(v.content, null);
  let buf: Buffer;
  if (v.kind === 'cover_letter') {
    const p = getProfile(user.id);
    const name = `${p.firstName} ${p.lastName}`.trim();
    buf = format === 'pdf' ? await letterPdf(content.text, name, [p.email, p.phone].filter(Boolean).join(' · ')) : await letterDocx(content.text, name);
  } else {
    const doc = content as CvDocument;
    const cv = resolveCv(doc);
    buf = format === 'pdf' ? await cvPdf(cv, doc.settings) : await cvDocx(cv, doc.settings);
  }
  audit(user.id, 'document.exported', v.id, { format });
  const name = (v.title || 'document').normalize('NFD').replace(/[^\w .-]/g, '').trim() || 'document';
  return c.body(new Uint8Array(buf), 200, {
    'content-type': format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'content-disposition': `attachment; filename="${name}.${format}"`,
    'cache-control': 'private, no-store',
  });
});
