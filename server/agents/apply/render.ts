import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } from 'docx';
import { renderCvHtml, renderLetterHtml } from '../../../shared/cvHtml';
import { type CvContent, type CvSettings, FR_LABELS, EN_LABELS, fmtDate } from '../../../shared/cv';
import { env } from '../../env';

let browserP: Promise<any> | null = null;
export async function browser() {
  if (!browserP) {
    browserP = (async () => {
      // createRequire honours NODE_PATH, so a globally provisioned Playwright is found as well as a project-local one.
      const { createRequire } = await import('node:module');
      const { chromium } = createRequire(import.meta.url)('playwright');
      return chromium.launch({ headless: env.apply.headless });
    })();
  }
  return browserP;
}

const FONT_LINK = '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@600;700;800&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet">';

export async function htmlToPdf(inner: string): Promise<Buffer> {
  const b = await browser();
  const page = await b.newPage();
  try {
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8">${FONT_LINK}<style>@page{size:A4;margin:0}body{margin:0}</style></head><body>${inner}</body></html>`, { waitUntil: 'load', timeout: 15000 }).catch(() => page.setContent(`<!doctype html><html><head><meta charset="utf-8"></head><body>${inner}</body></html>`));
    await page.waitForTimeout(150);
    return await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
  } finally {
    await page.close();
  }
}

export const cvPdf = (c: CvContent, s: CvSettings) => htmlToPdf(renderCvHtml(c, s));
export const letterPdf = (text: string, name: string, contact: string) => htmlToPdf(renderLetterHtml(text, { name, contact }));

export async function cvDocx(c: CvContent, s: CvSettings): Promise<Buffer> {
  const L = s.lang === 'fr' ? FR_LABELS : EN_LABELS;
  const kids: Paragraph[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: c.header.name, bold: true, size: 40 })] }),
    new Paragraph({ children: [new TextRun({ text: c.header.headline, size: 24 })] }),
    new Paragraph({ children: [new TextRun({ text: [c.header.email, c.header.phone, c.header.city, ...c.header.links.map((l) => l.url)].filter(Boolean).join(' · '), size: 18, color: '4A4F59' })], spacing: { after: 200 } }),
  ];
  const H = (t: string) => new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 80 }, children: [new TextRun({ text: t.toUpperCase(), bold: true, size: 20 })] });
  for (const k of s.order) {
    if (s.hiddenSections.includes(k)) continue;
    if (k === 'summary' && c.summary) kids.push(H(L.summary), new Paragraph({ children: [new TextRun(c.summary)] }));
    if (k === 'experience') {
      const ex = c.experiences.filter((e) => !e.hidden);
      if (ex.length) kids.push(H(L.experience));
      for (const e of ex) {
        kids.push(new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: `${e.title} — ${e.company}`, bold: true }), new TextRun({ text: `   ${fmtDate(e.start)} – ${e.current ? L.present : fmtDate(e.end)}`, color: '4A4F59' })] }));
        e.bullets.forEach((b) => kids.push(new Paragraph({ text: b, bullet: { level: 0 } })));
      }
    }
    if (k === 'education' && c.education.length) {
      kids.push(H(L.education));
      c.education.forEach((e) => kids.push(new Paragraph({ children: [new TextRun({ text: `${[e.degree, e.field].filter(Boolean).join(', ')} — ${e.school}`, bold: true }), new TextRun({ text: `   ${fmtDate(e.start)} – ${fmtDate(e.end)}`, color: '4A4F59' })] })));
    }
    if (k === 'skills' && c.skills.length) kids.push(H(L.skills), new Paragraph(c.skills.join(' · ')));
    if (k === 'languages' && c.languages.length) kids.push(H(L.languages), new Paragraph(c.languages.map((l) => `${l.name}${l.level ? ` (${l.level})` : ''}`).join(' · ')));
    if (k === 'projects' && c.projects.length) {
      kids.push(H(L.projects));
      c.projects.forEach((p) => kids.push(new Paragraph({ children: [new TextRun({ text: p.title, bold: true }), new TextRun(p.description ? ` — ${p.description}` : '')] })));
    }
  }
  const doc = new Document({ styles: { default: { document: { run: { font: 'Calibri', size: 21 } } } }, sections: [{ properties: { page: { margin: { top: s.margins * 56.7, bottom: s.margins * 56.7, left: s.margins * 56.7, right: s.margins * 56.7 } } }, children: kids }] });
  return Buffer.from(await Packer.toBuffer(doc));
}

export async function letterDocx(text: string, name: string): Promise<Buffer> {
  const doc = new Document({ sections: [{ children: [new Paragraph({ alignment: AlignmentType.LEFT, children: [new TextRun({ text: name, bold: true, size: 28 })], spacing: { after: 300 } }), ...text.split(/\n{2,}/).map((p) => new Paragraph({ text: p, spacing: { after: 200 } }))] }] });
  return Buffer.from(await Packer.toBuffer(doc));
}

/** Store a binary in the private files dir; returns path + sha. */
export function storeFile(userId: string, buf: Buffer, ext: string) {
  const dir = path.join(env.filesDir, userId);
  fs.mkdirSync(dir, { recursive: true });
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const p = path.join(dir, `${sha.slice(0, 24)}.${ext}`);
  fs.writeFileSync(p, buf, { mode: 0o600 });
  return { path: p, sha };
}
