import { Hono } from 'hono';
import { env } from '../env';
import { PUBLIC_PAGES } from '../spa';

/**
 * robots.txt and sitemap.xml, built from PUBLIC_URL so every environment points at its own address.
 * The sitemap lists the public pages only: the signed-in space, the API and private files stay out of it.
 */
export const seoRoutes = new Hono();

const origin = () => env.publicUrl.replace(/\/+$/, '');

export function robotsTxt() {
  return ['User-agent: *', 'Allow: /', 'Disallow: /app/', 'Disallow: /api/', 'Disallow: /files/', '', `Sitemap: ${origin()}/sitemap.xml`, ''].join('\n');
}

export function sitemapXml() {
  const urls = PUBLIC_PAGES.map((p) => `  <url><loc>${origin()}${p}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

seoRoutes.get('/robots.txt', (c) => c.body(robotsTxt(), 200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' }));
seoRoutes.get('/sitemap.xml', (c) => c.body(sitemapXml(), 200, { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }));
