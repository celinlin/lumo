import { politeText } from './http';
import { allowedByRobots } from './robots';
import { decodeEntities } from '../security/untrusted';

/**
 * Official logo of a company, read from its own website (apple-touch-icon → largest <link rel=icon> → /favicon.ico).
 * Only the employer's official domain is used (or logo.dev when LOGO_DEV_TOKEN is set). Returns null when nothing is found
 * (the UI then shows a monogram — never a guessed logo).
 */
export async function findLogo(domain: string): Promise<string | null> {
  // logo.dev (when configured) gives clean, square brand logos by domain. Its "publishable" key is meant to be used in URLs.
  const clean = domain.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  if (process.env.LOGO_DEV_TOKEN) return `https://img.logo.dev/${encodeURIComponent(clean)}?token=${encodeURIComponent(process.env.LOGO_DEV_TOKEN)}&size=128&format=png&retina=true`;
  const origin = `https://${domain.replace(/^https?:\/\//, '').replace(/\/.*$/, '')}`;
  try {
    if (!(await allowedByRobots(`${origin}/`))) return null;
    const { body, finalUrl } = await politeText(`${origin}/`, { accept: 'text/html', retries: 0, timeoutMs: 10000 });
    const links = [...body.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
    const pick = (rel: RegExp) =>
      links
        .filter((l) => rel.test(l.match(/rel=["']([^"']+)["']/i)?.[1] || ''))
        .map((l) => ({ href: l.match(/href=["']([^"']+)["']/i)?.[1], size: Number(l.match(/sizes=["'](\d+)x\d+["']/i)?.[1] || 0) }))
        .filter((x) => x.href)
        .sort((a, b) => b.size - a.size)[0]?.href;
    const href = pick(/apple-touch-icon/i) || pick(/^(shortcut )?icon$/i);
    if (href) return new URL(decodeEntities(href), finalUrl).toString();
    return `${new URL(finalUrl).origin}/favicon.ico`;
  } catch {
    return null;
  }
}
