import type { CvContent, CvSettings } from './cv';
import { FR_LABELS, EN_LABELS, fmtDate } from './cv';

/**
 * Single CV renderer (HTML string). Used for the live A4 preview, the Apply preview and server-side PDF export,
 * so what the user sees is exactly what is sent. ATS-friendly: real text, single column flow, standard headings.
 */
const esc = (s: string) => (s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const FONTS: Record<CvSettings['font'], string> = {
  inter: "'Inter', 'Helvetica Neue', Arial, sans-serif",
  manrope: "'Manrope', 'Helvetica Neue', Arial, sans-serif",
  serif: "'Instrument Serif', Georgia, 'Times New Roman', serif",
};

export function renderCvHtml(c: CvContent, s: CvSettings, opts: { highlight?: Set<string> } = {}) {
  const L = s.lang === 'fr' ? FR_LABELS : EN_LABELS;
  const hl = (key: string, html: string) => (opts.highlight?.has(key) ? `<span class="cv-hl">${html}</span>` : html);
  const head = (t: string) => `<h2 class="cv-h">${esc(t)}</h2>`;
  const sections: Record<string, string> = {};
  if (c.summary) sections.summary = `<section>${head(L.summary)}<p class="cv-p">${hl('summary', esc(c.summary))}</p></section>`;
  const ex = c.experiences.filter((e) => !e.hidden);
  if (ex.length)
    sections.experience = `<section>${head(L.experience)}${ex
      .map(
        (e) => `<div class="cv-item"><div class="cv-row"><p class="cv-strong">${esc(e.title)} <span class="cv-at">· ${esc(e.company)}</span></p><p class="cv-date">${esc(fmtDate(e.start))}${e.start ? ' – ' : ''}${e.current ? L.present : esc(fmtDate(e.end))}</p></div>${e.location ? `<p class="cv-meta">${esc(e.location)}</p>` : ''}<ul class="cv-ul">${hl(`exp.${e.id}.bullets`, e.bullets.map((b) => `<li>${esc(b)}</li>`).join(''))}</ul></div>`,
      )
      .join('')}</section>`;
  if (c.education.length)
    sections.education = `<section>${head(L.education)}${c.education
      .map((e) => `<div class="cv-item"><div class="cv-row"><p class="cv-strong">${esc([e.degree, e.field].filter(Boolean).join(', ') || e.school)} <span class="cv-at">· ${esc(e.school)}</span></p><p class="cv-date">${esc(fmtDate(e.start))}${e.start ? ' – ' : ''}${esc(fmtDate(e.end))}</p></div>${e.details ? `<p class="cv-meta">${esc(e.details)}</p>` : ''}</div>`)
      .join('')}</section>`;
  if (c.skills.length) sections.skills = `<section>${head(L.skills)}<p class="cv-p">${hl('skills', c.skills.map(esc).join(' · '))}</p></section>`;
  if (c.languages.length) sections.languages = `<section>${head(L.languages)}<p class="cv-p">${c.languages.map((l) => `${esc(l.name)}${l.level ? ` <span class="cv-at">(${esc(l.level)})</span>` : ''}`).join(' · ')}</p></section>`;
  if (c.projects.length) sections.projects = `<section>${head(L.projects)}${c.projects.map((p) => `<div class="cv-item"><p class="cv-strong">${esc(p.title)}</p>${p.description ? `<p class="cv-meta">${esc(p.description)}</p>` : ''}</div>`).join('')}</section>`;

  const body = s.order.filter((k) => !s.hiddenSections.includes(k)).map((k) => sections[k] || '').join('');
  const contact = [c.header.email, c.header.phone, c.header.city, ...c.header.links.map((l) => l.url.replace(/^https?:\/\/(www\.)?/, ''))].filter(Boolean).map(esc).join('<span class="cv-sep">·</span>');
  const isEditorial = s.template === 'editorial';
  const isCompact = s.template === 'compact';

  const css = `
  .cv{font-family:${FONTS[s.font]};font-size:${s.fontSize}pt;line-height:1.42;color:#15181d;padding:${s.margins}mm;box-sizing:border-box;width:210mm;min-height:297mm;background:#fff}
  .cv *{box-sizing:border-box;margin:0;padding:0}
  .cv-name{font-family:${s.font === 'serif' ? FONTS.serif : FONTS.manrope};font-weight:800;font-size:${isCompact ? 20 : 26}pt;letter-spacing:-0.02em;line-height:1.05}
  .cv-headline{font-size:${s.fontSize + 1.5}pt;margin-top:3pt;color:${isEditorial ? s.accent : '#15181d'};font-weight:600}
  .cv-contact{margin-top:6pt;color:#4a4f59;font-size:${s.fontSize - 0.5}pt}
  .cv-sep{margin:0 5pt;color:#b4b7bf}
  .cv-header{padding-bottom:${isCompact ? 6 : 10}pt;margin-bottom:${isCompact ? 6 : 10}pt;border-bottom:${isEditorial ? `2pt solid ${s.accent}` : '0.75pt solid #d6d8dd'}}
  .cv-h{font-family:${FONTS.manrope};font-size:${s.fontSize - 0.5}pt;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${isEditorial ? s.accent : '#15181d'};margin:${isCompact ? 8 : 12}pt 0 5pt}
  .cv-p{margin:0}
  .cv-item{margin-bottom:${isCompact ? 5 : 8}pt;break-inside:avoid}
  .cv-row{display:flex;justify-content:space-between;gap:10pt;align-items:baseline}
  .cv-strong{font-weight:700}
  .cv-at{font-weight:500;color:#4a4f59}
  .cv-date{white-space:nowrap;color:#4a4f59;font-size:${s.fontSize - 0.5}pt;font-variant-numeric:tabular-nums}
  .cv-meta{color:#4a4f59;font-size:${s.fontSize - 0.5}pt}
  .cv-ul{margin:3pt 0 0 12pt}
  .cv-ul li{margin:1.5pt 0}
  .cv-hl{background:#E9F9C2;box-shadow:0 0 0 1.5pt #E9F9C2;border-radius:2pt}
  `;
  return `<style>${css}</style><article class="cv"><header class="cv-header"><h1 class="cv-name">${esc(c.header.name)}</h1>${c.header.headline ? `<p class="cv-headline">${hl('header.headline', esc(c.header.headline))}</p>` : ''}<p class="cv-contact">${contact}</p></header>${body}</article>`;
}

export function renderLetterHtml(text: string, opts: { name: string; contact: string; font?: CvSettings['font'] }) {
  const paras = text.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br/>')}</p>`).join('');
  return `<style>.lt{font-family:${FONTS[opts.font || 'inter']};font-size:11pt;line-height:1.6;color:#15181d;padding:22mm 24mm;width:210mm;min-height:297mm;background:#fff;box-sizing:border-box}.lt p{margin:0 0 11pt}.lt h1{font-family:${FONTS.manrope};font-size:16pt;margin:0 0 2pt}.lt .c{color:#4a4f59;font-size:10pt;margin-bottom:22pt}</style><article class="lt"><h1>${esc(opts.name)}</h1><p class="c">${esc(opts.contact)}</p>${paras}</article>`;
}
