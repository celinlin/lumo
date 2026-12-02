import type { CvContent, CvSettings } from './cv';
import { FR_LABELS, EN_LABELS, fmtDate } from './cv';

/**
 * Single CV renderer (HTML string). Used for the live A4 preview, the Candidatures thumbnails and server-side PDF
 * export, so what the user sees is exactly what is sent.
 * ATS rules for every template: real selectable text, one column, standard section headings, no tables, no images,
 * no text in graphics, one discreet accent colour at most.
 *
 * Templates:
 *  · editorial — confident name, accent rule, small-caps headings with a short accent dash. Modern, warm.
 *  · classic   — centred header, serif headings, hairline rules, black only. Conservative sectors.
 *  · compact   — dense, everything on one page for long profiles.
 */
const esc = (s: string) => (s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const FONT_IMPORT = "@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Bricolage+Grotesque:opsz,wght@12..96,600..800&family=Fraunces:opsz,wght@9..144,500..700&display=swap');";

/** Body font choices (keys are stored in CvSettings.font). */
const FONTS: Record<CvSettings['font'], string> = {
  inter: "'Inter', 'Helvetica Neue', Arial, sans-serif",
  manrope: "'Bricolage Grotesque', 'Inter', 'Helvetica Neue', Arial, sans-serif",
  serif: "'Fraunces', Georgia, 'Times New Roman', serif",
};
const HEAD_FONT: Record<CvSettings['template'], string> = {
  editorial: "'Bricolage Grotesque', 'Inter', Arial, sans-serif",
  classic: "'Fraunces', Georgia, 'Times New Roman', serif",
  compact: "'Inter', 'Helvetica Neue', Arial, sans-serif",
};

/** The old product accent (#6055F5) is mapped to the brand's professional CV accent: a deep, quiet vermilion-brown. */
export function cvAccent(s: CvSettings) {
  const a = (s.accent || '').toUpperCase();
  return !a || a === '#6055F5' ? '#9A3A1D' : s.accent;
}

export function renderCvHtml(c: CvContent, s: CvSettings, opts: { highlight?: Set<string> } = {}) {
  const L = s.lang === 'fr' ? FR_LABELS : EN_LABELS;
  const T = s.template;
  const accent = T === 'classic' ? '#1b1b1b' : cvAccent(s);
  const hl = (key: string, html: string) => (opts.highlight?.has(key) ? `<span class="cv-hl">${html}</span>` : html);
  const head = (t: string) => `<h2 class="cv-h"><span>${esc(t)}</span></h2>`;
  const dates = (a?: string, b?: string, current?: boolean) => `${esc(fmtDate(a))}${a ? ' – ' : ''}${current ? L.present : esc(fmtDate(b))}`;

  const sections: Record<string, string> = {};
  if (c.summary) sections.summary = `<section>${head(L.summary)}<p class="cv-p">${hl('summary', esc(c.summary))}</p></section>`;
  const ex = c.experiences.filter((e) => !e.hidden);
  if (ex.length)
    sections.experience = `<section>${head(L.experience)}${ex
      .map(
        (e) => `<div class="cv-item"><div class="cv-row"><p class="cv-strong">${esc(e.title)}<span class="cv-at"> · ${esc(e.company)}</span></p><p class="cv-date">${dates(e.start, e.end, e.current)}</p></div>${e.location ? `<p class="cv-meta">${esc(e.location)}</p>` : ''}${e.bullets.length ? `<ul class="cv-ul">${hl(`exp.${e.id}.bullets`, e.bullets.map((b) => `<li>${esc(b)}</li>`).join(''))}</ul>` : ''}</div>`,
      )
      .join('')}</section>`;
  if (c.education.length)
    sections.education = `<section>${head(L.education)}${c.education
      .map((e) => `<div class="cv-item"><div class="cv-row"><p class="cv-strong">${esc([e.degree, e.field].filter(Boolean).join(', ') || e.school)}<span class="cv-at"> · ${esc(e.school)}</span></p><p class="cv-date">${dates(e.start, e.end)}</p></div>${e.details ? `<p class="cv-meta">${esc(e.details)}</p>` : ''}</div>`)
      .join('')}</section>`;
  if (c.skills.length) sections.skills = `<section>${head(L.skills)}<p class="cv-p cv-skills">${hl('skills', c.skills.map(esc).join('<span class="cv-dot"> · </span>'))}</p></section>`;
  if (c.languages.length) sections.languages = `<section>${head(L.languages)}<p class="cv-p">${c.languages.map((l) => `${esc(l.name)}${l.level ? `<span class="cv-at"> (${esc(l.level)})</span>` : ''}`).join('<span class="cv-dot"> · </span>')}</p></section>`;
  if (c.projects.length) sections.projects = `<section>${head(L.projects)}${c.projects.map((p) => `<div class="cv-item"><p class="cv-strong">${esc(p.title)}</p>${p.description ? `<p class="cv-meta">${esc(p.description)}</p>` : ''}</div>`).join('')}</section>`;

  const body = s.order.filter((k) => !s.hiddenSections.includes(k)).map((k) => sections[k] || '').join('');
  const contactBits = [c.header.email, c.header.phone, c.header.city, ...c.header.links.map((l) => l.url.replace(/^https?:\/\/(www\.)?/, ''))].filter(Boolean).map(esc);
  const contact = contactBits.join('<span class="cv-sep">·</span>');
  const fs = s.fontSize;

  const base = `
  ${FONT_IMPORT}
  .cv{font-family:${FONTS[s.font]};font-size:${fs}pt;line-height:1.45;color:#1d1a17;padding:${s.margins}mm;box-sizing:border-box;width:210mm;min-height:297mm;background:#fff;-webkit-font-smoothing:antialiased}
  .cv *{box-sizing:border-box;margin:0;padding:0}
  .cv-name{font-family:${HEAD_FONT[T]};line-height:1.02}
  .cv-contact{color:#55504a;font-size:${fs - 0.6}pt}
  .cv-sep{margin:0 5pt;color:#b9b2aa}
  .cv-h{font-family:${HEAD_FONT[T]}}
  .cv-p{margin:0}
  .cv-item{break-inside:avoid}
  .cv-row{display:flex;justify-content:space-between;gap:12pt;align-items:baseline}
  .cv-strong{font-weight:650}
  .cv-at{font-weight:450;color:#55504a}
  .cv-date{white-space:nowrap;color:#55504a;font-size:${fs - 0.6}pt;font-variant-numeric:tabular-nums}
  .cv-meta{color:#55504a;font-size:${fs - 0.6}pt}
  .cv-ul{margin:3pt 0 0 11pt}
  .cv-ul li{margin:1.6pt 0;padding-left:1pt}
  .cv-ul li::marker{color:${accent}}
  .cv-dot{color:#b9b2aa}
  .cv-hl{background:#FBE3CF;box-shadow:0 0 0 1.5pt #FBE3CF;border-radius:2pt}
  `;

  const tpl: Record<CvSettings['template'], string> = {
    editorial: `
    .cv-header{padding-bottom:11pt;margin-bottom:4pt;border-bottom:1.6pt solid ${accent}}
    .cv-name{font-size:27pt;font-weight:800;letter-spacing:-0.025em;color:#1d1a17}
    .cv-headline{font-size:${fs + 1.4}pt;margin-top:4pt;color:${accent};font-weight:600}
    .cv-contact{margin-top:6pt}
    .cv-h{display:flex;align-items:center;gap:7pt;font-size:${fs - 0.4}pt;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#1d1a17;margin:13pt 0 6pt}
    .cv-h::before{content:'';display:block;width:14pt;height:1.6pt;background:${accent}}
    .cv-item{margin-bottom:8pt}`,
    classic: `
    .cv-header{text-align:center;padding-bottom:9pt;margin-bottom:2pt}
    .cv-name{font-size:24pt;font-weight:600;letter-spacing:-0.01em}
    .cv-headline{font-size:${fs + 1}pt;margin-top:3pt;color:#3a3632;font-style:italic;font-family:${HEAD_FONT.classic}}
    .cv-contact{margin-top:5pt}
    .cv-h{font-size:${fs + 1.2}pt;font-weight:600;color:#1d1a17;margin:12pt 0 5pt;padding-bottom:3pt;border-bottom:.6pt solid #cfc8c0}
    .cv-item{margin-bottom:7pt}`,
    compact: `
    .cv{line-height:1.36}
    .cv-header{display:flex;justify-content:space-between;align-items:flex-end;gap:12pt;padding-bottom:6pt;margin-bottom:2pt;border-bottom:.8pt solid #1d1a17}
    .cv-name{font-size:19pt;font-weight:700;letter-spacing:-0.015em}
    .cv-headline{font-size:${fs + 0.4}pt;margin-top:2pt;color:${accent};font-weight:600}
    .cv-contact{text-align:right;max-width:58%}
    .cv-h{font-size:${fs - 0.6}pt;font-weight:700;letter-spacing:.1em;text-transform:uppercase;margin:8pt 0 3pt;color:#1d1a17}
    .cv-item{margin-bottom:5pt}
    .cv-ul{margin-top:2pt}`,
  };

  const header =
    T === 'compact'
      ? `<header class="cv-header"><div><h1 class="cv-name">${esc(c.header.name)}</h1>${c.header.headline ? `<p class="cv-headline">${hl('header.headline', esc(c.header.headline))}</p>` : ''}</div><p class="cv-contact">${contact}</p></header>`
      : `<header class="cv-header"><h1 class="cv-name">${esc(c.header.name)}</h1>${c.header.headline ? `<p class="cv-headline">${hl('header.headline', esc(c.header.headline))}</p>` : ''}<p class="cv-contact">${contact}</p></header>`;

  return `<style>${base}${tpl[T] || tpl.editorial}</style><article class="cv cv--${T}">${header}${body}</article>`;
}

export function renderLetterHtml(text: string, opts: { name: string; contact: string; font?: CvSettings['font']; place?: string; date?: string }) {
  const paras = text.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br/>')}</p>`).join('');
  return `<style>${FONT_IMPORT}
  .lt{font-family:${FONTS[opts.font || 'inter']};font-size:10.8pt;line-height:1.62;color:#1d1a17;padding:24mm 25mm;width:210mm;min-height:297mm;background:#fff;box-sizing:border-box}
  .lt p{margin:0 0 10.5pt}.lt h1{font-family:'Bricolage Grotesque','Inter',sans-serif;font-weight:800;font-size:17pt;letter-spacing:-0.02em;margin:0 0 3pt}
  .lt .c{color:#55504a;font-size:9.6pt;margin-bottom:26pt;padding-bottom:10pt;border-bottom:1.2pt solid #9A3A1D}
  .lt .d{color:#55504a;font-size:9.6pt;margin-bottom:16pt}
  </style><article class="lt"><h1>${esc(opts.name)}</h1><p class="c">${esc(opts.contact)}</p>${opts.date ? `<p class="d">${esc(opts.place ? `${opts.place}, ${opts.date}` : opts.date)}</p>` : ''}${paras}</article>`;
}
