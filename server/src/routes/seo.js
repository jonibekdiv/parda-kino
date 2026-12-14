// SEO: robots.txt, sitemap.xml va har bir kino sahifasi uchun serverda title/description/Open Graph
import fs from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import { config } from '../config.js';
import { rows, one } from '../db/index.js';

export const seo = Router();

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const absolute = (url) => (url?.startsWith('/') ? config.clientUrl + url : url);

seo.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /profile\nDisallow: /api/\n\nSitemap: ${config.clientUrl}/sitemap.xml\n`));

seo.get('/sitemap.xml', async (req, res) => {
  const movies = await rows('SELECT slug, updated_at FROM movies WHERE NOT is_hidden ORDER BY id');
  const url = (loc, lastmod) => `<url><loc>${escape(config.clientUrl + loc)}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ''}</url>`;
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[url('/'), url('/movies'), url('/about'), url('/collections'), url('/requests'),...movies.map((m) => url(`/movies/${m.slug}`, m.updated_at))].join('')}</urlset>`);
});

export function injectMeta(html, { title, description, url, image }) {
  const tags = [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}">`,
    `<link rel="canonical" href="${escape(url)}">`,
    `<meta property="og:title" content="${escape(title)}">`,
    `<meta property="og:description" content="${escape(description)}">`,
    `<meta property="og:url" content="${escape(url)}">`,
    `<meta property="og:type" content="website">`,
    image ? `<meta property="og:image" content="${escape(image)}">` : '',
    config.googleVerification ? `<meta name="google-site-verification" content="${escape(config.googleVerification)}">` : '',
  ].join('\n    ');
  return html.replace(/<!--meta-->[\s\S]*?<!--\/meta-->/, () => tags);
}

if (fs.existsSync(config.clientDist)) {
  seo.use(express.static(config.clientDist, { index: false, maxAge: '1y', setHeaders: (res, file) => { if (!file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'no-cache'); } }));

  const template = fs.readFileSync(path.join(config.clientDist, 'index.html'), 'utf8');
  const pages = {
    '/': ['Parda Kino — onlayn kinoteatr | pardakino.uz', 'Parda Kino: ochiq litsenziyali kino va multfilmlarni onlayn tomosha qiling, baholang va Telegram bot orqali yuklab oling.'],
    '/movies': ['Kinolar katalogi — Parda', 'Janr, yil, davlat va til bo\'yicha kino qidirish.'],
    '/about': ['Sayt haqida — Parda', 'Parda kino platformasi haqida ma\'lumot.'],
  };

  seo.use(async (req, res, next) => {
    if (req.method !== 'GET' || path.extname(req.path)) return next();
    let status = 200;
    let meta = { title: pages[req.path]?.[0] ?? 'Parda — onlayn kinoteatr', description: pages[req.path]?.[1] ?? pages['/'][1], url: config.clientUrl + req.path };
    const match = /^\/movies\/([\w-]+)$/.exec(req.path);
    if (match) {
      const m = await one('SELECT title, year, description_uz, description_en, poster_url FROM movies WHERE slug=$1 AND NOT is_hidden', [match[1]]);
      if (m) meta = { ...meta, title: `${m.title} (${m.year}) — onlayn ko'rish | Parda Kino`, description: (m.description_uz || m.description_en).slice(0, 200), image: absolute(m.poster_url) };
      else status = 404;
    } else if (!pages[req.path] && !/^\/(login|register|verify-email|forgot-password|reset-password|profile|favorites|notifications|admin|requests|collections)(\/|$)/.test(req.path)) {
      status = 404;
    }
    res.status(status).type('html').send(injectMeta(template, meta));
  });
}
