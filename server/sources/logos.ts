import { politeText } from './http';
import { allowedByRobots } from './robots';
import { decodeEntities } from '../security/untrusted';

/**
 * Official logo of a company, read from its own website (apple-touch-icon → largest <link rel=icon> → /favicon.ico).
 * Only the employer's official domain is used; no third-party logo service. Returns null when nothing is found
 * (the UI then shows a monogram — never a guessed logo).
 */
export async function findLogo(domain: string): Promise<string | null> {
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
