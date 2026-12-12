// Admin API. Barcha yo'llar requireAuth + requireAdmin bilan himoyalangan.
import { Router } from 'express';
import { z } from 'zod';
import { query, rows, one, tx } from '../db/index.js';
import { parse, paging, idParam, safeUrl, HttpError } from '../lib/http.js';
import { requireAuth, requireAdmin } from '../lib/auth.js';
import { upload } from '../lib/upload.js';
import { CARD, listMovies } from '../services/movies.js';
import { slugify } from '../lib/slug.js';
import { Telegram } from 'telegraf';
import { config } from '../config.js';
import { announceMovie } from '../services/broadcast.js';

export const admin = Router();
admin.use(requireAuth, requireAdmin);

const like = (q) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;
const found = (row) => {
  if (!row) throw new HttpError(404, 'Topilmadi', 'NOT_FOUND');
  return row;
};

admin.get('/stats', async (req, res) => {
  const totals = await one(`SELECT
    (SELECT count(*)::int FROM users) AS users,
    (SELECT count(*)::int FROM movies) AS movies,
    (SELECT count(*)::int FROM users WHERE created_at >= date_trunc('day', now())) AS "newToday",
    (SELECT count(*)::int FROM users WHERE last_active_at >= now() - interval '1 day') AS "activeDay",
    (SELECT count(*)::int FROM users WHERE last_active_at >= now() - interval '30 days') AS "activeMonth",
    (SELECT count(*)::int FROM views_log WHERE created_at >= now() - interval '1 day') AS "viewsDay",
    (SELECT count(*)::int FROM views_log WHERE created_at >= now() - interval '30 days') AS "viewsMonth",
    (SELECT count(*)::int FROM comments) AS comments,
    (SELECT count(*)::int FROM reports WHERE status='open') AS "openReports",
    (SELECT count(*)::int FROM bot_users) AS "botUsers",
    (SELECT count(*)::int FROM bot_users WHERE last_seen_at >= now() - interval '1 day') AS "botActiveDay",
    (SELECT count(*)::int FROM downloads) AS downloads`);
  const [topViewed, topDownloaded, topGenres, daily] = await Promise.all([
    rows('SELECT id, title, views AS value FROM movies ORDER BY views DESC LIMIT 5'),
    rows('SELECT id, title, downloads AS value FROM movies ORDER BY downloads DESC LIMIT 5'),
    rows('SELECT g.id, g.name_uz AS title, COALESCE(sum(m.views),0)::int AS value FROM genres g LEFT JOIN movie_genres mg ON mg.genre_id=g.id LEFT JOIN movies m ON m.id=mg.movie_id GROUP BY g.id ORDER BY value DESC LIMIT 6'),
    rows(`SELECT to_char(d, 'MM-DD') AS day,
      (SELECT count(*)::int FROM views_log v WHERE v.created_at >= d AND v.created_at < d + interval '1 day') AS views,
      (SELECT count(*)::int FROM users u WHERE u.created_at >= d AND u.created_at < d + interval '1 day') AS signups
      FROM generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') AS d ORDER BY d`),
  ]);
  res.json({ totals, topViewed, topDownloaded, topGenres, daily });
});

// ---------- Kinolar ----------
const movieSchema = z.object({
  title: z.string().trim().min(1).max(200),
  originalTitle: z.string().trim().max(200).default(''),
  year: z.number().int().min(1880).max(2100),
  country: z.string().trim().max(80).default(''),
  languages: z.array(z.enum(['uz', 'ru', 'en'])).default([]),
  isTranslated: z.boolean().default(false),
  durationMin: z.number().int().min(0).max(1000).default(0),
  director: z.string().trim().max(150).default(''),
  actors: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
  descriptionUz: z.string().trim().max(5000).default(''),
  descriptionRu: z.string().trim().max(5000).default(''),
  descriptionEn: z.string().trim().max(5000).default(''),
  imdbRating: z.number().min(0).max(10).nullish(),
  ageRating: z.union([z.literal(0), z.literal(6), z.literal(12), z.literal(16), z.literal(18)]).default(0),
  posterUrl: safeUrl.default(''),
  backdropUrl: safeUrl.default(''),
  trailerUrl: safeUrl.default(''),
  downloadUrl: safeUrl.default(''),
  telegramFileId: z.string().trim().max(300).default(''),
  licenseNote: z.string().trim().max(500).default(''),
  isHidden: z.boolean().default(false),
  isRecommended: z.boolean().default(false),
  genreIds: z.array(z.number().int().positive()).max(10).default([]),
  sources: z.array(z.object({ quality: z.string().trim().min(2).max(10), url: safeUrl.refine(Boolean, 'URL kerak') })).max(8).default([]),
  subtitles: z.array(z.object({ lang: z.enum(['uz', 'ru', 'en']), label: z.string().trim().min(1).max(40), url: safeUrl.refine(Boolean, 'URL kerak') })).max(6).default([]),
});

const columns = (d) => ({
  title: d.title, original_title: d.originalTitle, year: d.year, country: d.country, languages: d.languages, is_translated: d.isTranslated,
  duration_min: d.durationMin, director: d.director, actors: d.actors, description_uz: d.descriptionUz, description_ru: d.descriptionRu,
  description_en: d.descriptionEn, imdb_rating: d.imdbRating ?? null, poster_url: d.posterUrl || null, backdrop_url: d.backdropUrl || null,
  trailer_url: d.trailerUrl || null, download_url: d.downloadUrl || null, telegram_file_id: d.telegramFileId || null,
  license_note: d.licenseNote, is_hidden: d.isHidden, is_recommended: d.isRecommended, age_rating: d.ageRating,
});

async function saveRelations(q, id, d) {
  await q('DELETE FROM movie_genres WHERE movie_id=$1', [id]);
  await q('DELETE FROM video_sources WHERE movie_id=$1', [id]);
  await q('DELETE FROM subtitles WHERE movie_id=$1', [id]);
  for (const g of new Set(d.genreIds)) await q('INSERT INTO movie_genres (movie_id, genre_id) VALUES ($1,$2)', [id, g]);
  for (const s of d.sources) await q('INSERT INTO video_sources (movie_id, quality, url) VALUES ($1,$2,$3)', [id, s.quality, s.url]);
  for (const s of d.subtitles) await q('INSERT INTO subtitles (movie_id, lang, label, url) VALUES ($1,$2,$3,$4)', [id, s.lang, s.label, s.url]);
}

admin.get('/movies', async (req, res) => {
  const f = parse(z.object({ q: z.string().max(100).optional(), ...paging }), req.query);
  res.json(await listMovies(f, { includeHidden: true }));
});

admin.get('/movies/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const movie = found(await one(`SELECT ${CARD}, m.director, m.actors, m.trailer_url AS "trailerUrl", m.download_url AS "downloadUrl", m.telegram_file_id AS "telegramFileId", m.license_note AS "licenseNote", m.is_recommended AS "isRecommended" FROM movies m WHERE m.id=$1`, [id]));
  movie.sources = await rows('SELECT quality, url FROM video_sources WHERE movie_id=$1', [id]);
  movie.subtitles = await rows('SELECT lang, label, url FROM subtitles WHERE movie_id=$1', [id]);
  res.json(movie);
});

admin.post('/movies', async (req, res) => {
  const d = parse(movieSchema, req.body);
  const created = await tx(async (q) => {
    const base = slugify(`${d.title}-${d.year}`);
    const taken = (await q('SELECT 1 FROM movies WHERE slug=$1', [base])).rows.length;
    const data = { slug: taken ? `${base}-${Date.now().toString(36)}` : base, ...columns(d) };
    const keys = Object.keys(data);
    const row = (await q(`INSERT INTO movies (${keys.join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id, slug`, Object.values(data))).rows[0];
    await saveRelations(q, row.id, d);
    if (!d.isHidden) {
      await q("INSERT INTO notifications (user_id, type, title, body, link) SELECT id, 'new_movie', 'Yangi kino qo''shildi', $1, $2 FROM users", [d.title, `/movies/${row.slug}`]);
    }
    return row;
  });
  // yangi kino haqida bot foydalanuvchilariga xabar
  if (!d.isHidden && config.botToken && !config.isTest) {
    await announceMovie(new Telegram(config.botToken), created.id, config.botUsername).catch((e) => console.error('E\'lon:', e.message));
  }
  res.status(201).json(created);
});

admin.put('/movies/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const d = parse(movieSchema, req.body);
  await tx(async (q) => {
    const data = columns(d);
    const keys = Object.keys(data);
    const result = await q(`UPDATE movies SET ${keys.map((k, i) => `${k}=$${i + 1}`).join(',')}, updated_at=now() WHERE id=$${keys.length + 1} RETURNING id`, [...Object.values(data), id]);
    found(result.rows[0]);
    await saveRelations(q, id, d);
  });
  res.json({ ok: true });
});

admin.patch('/movies/:id/visibility', async (req, res) => {
  const { isHidden } = parse(z.object({ isHidden: z.boolean() }), req.body);
  found(await one('UPDATE movies SET is_hidden=$1 WHERE id=$2 RETURNING id', [isHidden, idParam(req.params.id)]));
  res.json({ ok: true });
});

admin.delete('/movies/:id', async (req, res) => {
  found(await one('DELETE FROM movies WHERE id=$1 RETURNING id', [idParam(req.params.id)]));
  res.status(204).end();
});

for (const kind of ['image', 'video', 'subtitle']) {
  admin.post(`/upload/${kind}`, upload(kind), (req, res) => res.status(201).json({ url: req.fileUrl }));
}

admin.post('/genres', async (req, res) => {
  const d = parse(z.object({ uz: z.string().trim().min(2).max(40), ru: z.string().trim().min(2).max(40), en: z.string().trim().min(2).max(40) }), req.body);
  res.status(201).json(await one('INSERT INTO genres (slug, name_uz, name_ru, name_en) VALUES ($1,$2,$3,$4) RETURNING id', [slugify(d.en), d.uz, d.ru, d.en]));
});

admin.delete('/genres/:id', async (req, res) => {
  await query('DELETE FROM genres WHERE id=$1', [idParam(req.params.id)]);
  res.status(204).end();
});

// ---------- Foydalanuvchilar ----------
const USER = 'id, email, first_name AS "firstName", last_name AS "lastName", role, is_blocked AS "isBlocked", email_verified AS "emailVerified", created_at AS "createdAt", last_active_at AS "lastActiveAt"';

admin.get('/users', async (req, res) => {
  const f = parse(z.object({ q: z.string().max(100).default(''), ...paging }), req.query);
  const where = "WHERE email ILIKE $1 OR (first_name || ' ' || last_name) ILIKE $1";
  const { total } = await one(`SELECT count(*)::int AS total FROM users ${where}`, [like(f.q)]);
  const items = await rows(`SELECT ${USER} FROM users ${where} ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [like(f.q), f.limit, (f.page - 1) * f.limit]);
  res.json({ items, total, page: f.page, pages: Math.max(1, Math.ceil(total / f.limit)) });
});

admin.get('/users/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const user = found(await one(`SELECT ${USER}, bio,
    (SELECT count(*)::int FROM favorites WHERE user_id=users.id) AS favorites,
    (SELECT count(*)::int FROM comments WHERE user_id=users.id) AS comments,
    (SELECT count(*)::int FROM ratings WHERE user_id=users.id) AS ratings,
    (SELECT count(*)::int FROM downloads WHERE user_id=users.id) AS downloads
    FROM users WHERE id=$1`, [id]));
  res.json(user);
});

admin.patch('/users/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const d = parse(z.object({ isBlocked: z.boolean().optional(), role: z.enum(['user', 'admin']).optional() }), req.body);
  if (id === req.user.id) throw new HttpError(400, 'O\'z rolingiz yoki blok holatingizni o\'zgartira olmaysiz');
  found(await one('UPDATE users SET is_blocked=COALESCE($1,is_blocked), role=COALESCE($2,role) WHERE id=$3 RETURNING id', [d.isBlocked ?? null, d.role ?? null, id]));
  if (d.isBlocked) await query("DELETE FROM tokens WHERE user_id=$1 AND type='refresh'", [id]);
  res.json({ ok: true });
});

// ---------- Izohlar va shikoyatlar ----------
admin.get('/comments', async (req, res) => {
  const f = parse(z.object({ q: z.string().max(100).default(''), ...paging }), req.query);
  const { total } = await one('SELECT count(*)::int AS total FROM comments WHERE body ILIKE $1', [like(f.q)]);
  const items = await rows(
    `SELECT c.id, c.body, c.is_hidden AS "isHidden", c.created_at AS "createdAt", u.email AS author, m.title, m.slug
     FROM comments c JOIN users u ON u.id=c.user_id JOIN movies m ON m.id=c.movie_id WHERE c.body ILIKE $1 ORDER BY c.created_at DESC LIMIT $2 OFFSET $3`,
    [like(f.q), f.limit, (f.page - 1) * f.limit],
  );
  res.json({ items, total, page: f.page, pages: Math.max(1, Math.ceil(total / f.limit)) });
});

admin.patch('/comments/:id', async (req, res) => {
  const { isHidden } = parse(z.object({ isHidden: z.boolean() }), req.body);
  found(await one('UPDATE comments SET is_hidden=$1 WHERE id=$2 RETURNING id', [isHidden, idParam(req.params.id)]));
  res.json({ ok: true });
});

admin.delete('/comments/:id', async (req, res) => {
  found(await one('DELETE FROM comments WHERE id=$1 RETURNING id', [idParam(req.params.id)]));
  res.status(204).end();
});

admin.get('/reports', async (req, res) => {
  res.json({ items: await rows(
    `SELECT r.id, r.reason, r.status, r.created_at AS "createdAt", c.id AS "commentId", c.body, c.is_hidden AS "isHidden", u.email AS reporter, a.email AS author
     FROM reports r JOIN comments c ON c.id=r.comment_id JOIN users u ON u.id=r.user_id JOIN users a ON a.id=c.user_id ORDER BY (r.status='open') DESC, r.created_at DESC LIMIT 200`,
  ) });
});

admin.post('/reports/:id/resolve', async (req, res) => {
  found(await one("UPDATE reports SET status='resolved' WHERE id=$1 RETURNING id", [idParam(req.params.id)]));
  res.json({ ok: true });
});

// ---------- Telegram bot ----------
const channelSchema = z.object({
  chatId: z.string().trim().regex(/^(@\w{4,}|-100\d{5,})$/, '@kanal_nomi yoki -100... ko\'rinishida bo\'lsin'),
  title: z.string().trim().min(2).max(100),
  inviteUrl: z.string().trim().regex(/^https:\/\/t\.me\/[\w+/-]+$/, 'https://t.me/... havolasi bo\'lsin'),
  isActive: z.boolean().default(true),
});

admin.get('/channels', async (req, res) => res.json({ items: await rows('SELECT id, chat_id AS "chatId", title, invite_url AS "inviteUrl", is_active AS "isActive" FROM channels ORDER BY id') }));

admin.post('/channels', async (req, res) => {
  const d = parse(channelSchema, req.body);
  res.status(201).json(await one('INSERT INTO channels (chat_id, title, invite_url, is_active) VALUES ($1,$2,$3,$4) RETURNING id', [d.chatId, d.title, d.inviteUrl, d.isActive]));
});

admin.patch('/channels/:id', async (req, res) => {
  const { isActive } = parse(z.object({ isActive: z.boolean() }), req.body);
  found(await one('UPDATE channels SET is_active=$1 WHERE id=$2 RETURNING id', [isActive, idParam(req.params.id)]));
  res.json({ ok: true });
});

admin.delete('/channels/:id', async (req, res) => {
  await query('DELETE FROM channels WHERE id=$1', [idParam(req.params.id)]);
  res.status(204).end();
});

admin.get('/downloads', async (req, res) => {
  res.json({ items: await rows(
    `SELECT d.id, d.telegram_id::text AS "telegramId", b.username, u.email, m.title, d.created_at AS "createdAt"
     FROM downloads d JOIN movies m ON m.id=d.movie_id LEFT JOIN users u ON u.id=d.user_id LEFT JOIN bot_users b ON b.telegram_id=d.telegram_id ORDER BY d.created_at DESC LIMIT 200`,
  ) });
});

// ---------- Xavfsizlik jurnali ----------
admin.get('/audit', async (req, res) => {
  const f = parse(z.object({ q: z.string().max(100).default(''), ...paging }), req.query);
  const where = "WHERE a.action ILIKE $1 OR COALESCE(u.email,'') ILIKE $1";
  const { total } = await one(`SELECT count(*)::int AS total FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ${where}`, [like(f.q)]);
  const items = await rows(
    `SELECT a.id, a.action, a.target, a.ip, a.created_at AS "createdAt", u.email FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ${where} ORDER BY a.id DESC LIMIT $2 OFFSET $3`,
    [like(f.q), f.limit, (f.page - 1) * f.limit],
  );
  res.json({ items, total, page: f.page, pages: Math.max(1, Math.ceil(total / f.limit)) });
});

admin.post('/announcements', async (req, res) => {
  const d = parse(z.object({ title: z.string().trim().min(2).max(120), body: z.string().trim().max(1000).default('') }), req.body);
  const result = await query("INSERT INTO notifications (user_id, type, title, body) SELECT id, 'announcement', $1, $2 FROM users RETURNING id", [d.title, d.body]);
  res.status(201).json({ sent: result.rows.length });
});
