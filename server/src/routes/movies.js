// Ommaviy katalog va kinoga tegishli foydalanuvchi amallari
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { query, rows, one, tx } from '../db/index.js';
import { parse, paging, idParam, HttpError } from '../lib/http.js';
import { optionalAuth, requireAuth, requireVerified } from '../lib/auth.js';
import { CARD, SORTS, listMovies, similarMovies, recalcRating } from '../services/movies.js';
import { checkSpam, commentBody } from './comments.js';

export const movies = Router();

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  genre: z.string().max(60).optional(),
  year: z.coerce.number().int().min(1880).max(2100).optional(),
  country: z.string().max(80).optional(),
  language: z.string().max(5).optional(),
  sort: z.enum(Object.keys(SORTS)).default('added'),
  translated: z.coerce.boolean().optional(),
  recommended: z.coerce.boolean().optional(),
  ...paging,
});

movies.get('/', async (req, res) => res.json(await listMovies(parse(listQuery, req.query))));

// hamma uchun bir xil javob: CDN 30 s saqlaydi, keyin fonda yangilaydi
const PUBLIC_CACHE = 'public, max-age=0, s-maxage=30, stale-while-revalidate=600';

movies.get('/home', async (req, res) => {
  const sections = {
    trending: { sort: 'trending' }, newest: { sort: 'newest' }, popular: { sort: 'popular' }, mostViewed: { sort: 'views' },
    top: { sort: 'views', limit: 10 }, recommended: { recommended: true },uzbek: { language: 'uz' }, russian: { language: 'ru' }, translated: { translated: true }, added: { sort: 'added' },
  };
  const entries = await Promise.all(Object.entries(sections).map(async ([key, f]) => [key, (await listMovies({ ...f, limit: 12 })).items]));
  res.set('Cache-Control', PUBLIC_CACHE).json(Object.fromEntries(entries));
});

movies.get('/random', async (req, res) => {
  const movie = await one('SELECT slug FROM movies WHERE NOT is_hidden AND slug <> $1 ORDER BY random() LIMIT 1', [String(req.query.not || '')]);
  if (!movie) throw new HttpError(404, 'Kino topilmadi', 'NOT_FOUND');
  res.set('Cache-Control', 'no-store').json(movie);
});

movies.get('/recent-comments', async (req, res) => {
  res.set('Cache-Control', PUBLIC_CACHE).json({ items: await rows(
    `SELECT c.id, left(c.body, 140) AS body, c.created_at AS "createdAt", u.first_name AS author, u.avatar_url AS "avatarUrl", m.title, m.slug
     FROM comments c JOIN users u ON u.id=c.user_id JOIN movies m ON m.id=c.movie_id
     WHERE NOT c.is_hidden AND NOT m.is_hidden ORDER BY c.created_at DESC LIMIT 6`,
  ) });
});

movies.get('/filters', async (req, res) => {
  const [genres, years, countries] = await Promise.all([
    rows('SELECT g.id, g.slug, g.name_uz AS uz, g.name_ru AS ru, g.name_en AS en, count(m.id)::int AS count FROM genres g LEFT JOIN movie_genres mg ON mg.genre_id=g.id LEFT JOIN movies m ON m.id=mg.movie_id AND NOT m.is_hidden GROUP BY g.id ORDER BY g.id'),
    rows('SELECT DISTINCT year FROM movies WHERE NOT is_hidden ORDER BY year DESC'),
    rows("SELECT DISTINCT country FROM movies WHERE NOT is_hidden AND country <> '' ORDER BY country"),
  ]);
  res.json({ genres, years: years.map((r) => r.year), countries: countries.map((r) => r.country), languages: ['uz', 'ru', 'en'] });
});

async function visibleMovie(id, user) {
  const movie = await one('SELECT id, is_hidden FROM movies WHERE id=$1', [idParam(id)]);
  if (!movie || (movie.is_hidden && user?.role !== 'admin')) throw new HttpError(404, 'Kino topilmadi', 'NOT_FOUND');
  return movie;
}

movies.get('/:slug', optionalAuth, async (req, res) => {
  const movie = await one(
    `SELECT ${CARD}, m.director, m.actors, m.trailer_url AS "trailerUrl", m.license_note AS "licenseNote",
       (m.telegram_file_id IS NOT NULL OR m.download_url IS NOT NULL) AS "downloadable",
       (SELECT count(*)::int FROM favorites f WHERE f.movie_id=m.id) AS "favoritesCount"
     FROM movies m WHERE m.slug=$1 AND (NOT m.is_hidden OR $2::boolean)`,
    [req.params.slug, req.user?.role === 'admin'],
  );
  if (!movie) throw new HttpError(404, 'Kino topilmadi', 'NOT_FOUND');
  const [sources, subtitles, similar] = await Promise.all([
    rows('SELECT quality, url FROM video_sources WHERE movie_id=$1 ORDER BY length(quality) DESC, quality DESC', [movie.id]),
    rows('SELECT lang, label, url FROM subtitles WHERE movie_id=$1 ORDER BY lang', [movie.id]),
    similarMovies(movie.id),
  ]);
  let mine = null;
  if (req.user) {
    mine = await one(
      `SELECT EXISTS(SELECT 1 FROM favorites WHERE user_id=$1 AND movie_id=$2) AS favorite,
        EXISTS(SELECT 1 FROM user_lists WHERE user_id=$1 AND movie_id=$2 AND list='later') AS later,
        EXISTS(SELECT 1 FROM user_lists WHERE user_id=$1 AND movie_id=$2 AND list='watched') AS watched,
        (SELECT score FROM ratings WHERE user_id=$1 AND movie_id=$2) AS rating,
        (SELECT position_sec FROM watch_progress WHERE user_id=$1 AND movie_id=$2) AS position`,
      [req.user.id, movie.id],
    );
  }
  const telegramUrl = config.botUsername && movie.downloadable ? `https://t.me/${config.botUsername}?start=movie_${movie.id}` : null;
  res.json({ ...movie, sources, subtitles, similar, mine, telegramUrl });
});

const viewLimiter = rateLimit({ windowMs: 60 * 60000, limit: 3, skip: () => config.isTest, keyGenerator: (req) => `${req.ip.replace(/:[\da-f]*:[\da-f]*:[\da-f]*:[\da-f]*$/i, '')}|${req.params.id}`, validate: false, handler: (req, res) => res.status(204).end() });

movies.post('/:id/view', viewLimiter, optionalAuth, async (req, res) => {
  const movie = await visibleMovie(req.params.id, req.user);
  await query('UPDATE movies SET views = views + 1 WHERE id=$1', [movie.id]);
  await query('INSERT INTO views_log (movie_id, user_id) VALUES ($1,$2)', [movie.id, req.user?.id ?? null]);
  res.status(204).end();
});

movies.put('/:id/progress', requireAuth, async (req, res) => {
  const movie = await visibleMovie(req.params.id, req.user);
  const data = parse(z.object({ position: z.number().min(0).max(100000), duration: z.number().min(0).max(100000) }), req.body);
  await query(
    `INSERT INTO watch_progress (user_id, movie_id, position_sec, duration_sec) VALUES ($1,$2,$3,$4)
     ON CONFLICT (user_id, movie_id) DO UPDATE SET position_sec=$3, duration_sec=$4, updated_at=now()`,
    [req.user.id, movie.id, Math.round(data.position), Math.round(data.duration)],
  );
  res.status(204).end();
});

movies.put('/:id/favorite', requireAuth, async (req, res) => {
  const movie = await visibleMovie(req.params.id, req.user);
  // PRIMARY KEY (user_id, movie_id) takroriy qo'shishga yo'l qo'ymaydi
  await query('INSERT INTO favorites (user_id, movie_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, movie.id]);
  res.json({ favorite: true });
});

movies.delete('/:id/favorite', requireAuth, async (req, res) => {
  await query('DELETE FROM favorites WHERE user_id=$1 AND movie_id=$2', [req.user.id, idParam(req.params.id)]);
  res.json({ favorite: false });
});

const listName = (value) => parse(z.enum(['later', 'watched']), value);

movies.put('/:id/list/:list', requireAuth, async (req, res) => {
  const movie = await visibleMovie(req.params.id, req.user);
  await query('INSERT INTO user_lists (user_id, movie_id, list) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [req.user.id, movie.id, listName(req.params.list)]);
  res.json({ ok: true });
});

movies.delete('/:id/list/:list', requireAuth, async (req, res) => {
  await query('DELETE FROM user_lists WHERE user_id=$1 AND movie_id=$2 AND list=$3', [req.user.id, idParam(req.params.id), listName(req.params.list)]);
  res.json({ ok: true });
});

const ratingResult =(id) => one('SELECT rating_avg::float AS "ratingAvg", rating_count AS "ratingCount" FROM movies WHERE id=$1', [id]);

movies.put('/:id/rating', requireAuth, requireVerified, async (req, res) => {
  const movie = await visibleMovie(req.params.id, req.user);
  const { score } = parse(z.object({ score: z.number().int().min(1).max(10) }), req.body);
  await tx(async (q) => {
    await q('INSERT INTO ratings (user_id, movie_id, score) VALUES ($1,$2,$3) ON CONFLICT (user_id, movie_id) DO UPDATE SET score=$3, updated_at=now()', [req.user.id, movie.id, score]);
    await recalcRating(q, movie.id);
  });
  res.json({ score, ...(await ratingResult(movie.id)) });
});

movies.delete('/:id/rating', requireAuth, async (req, res) => {
  const id = idParam(req.params.id);
  await tx(async (q) => {
    await q('DELETE FROM ratings WHERE user_id=$1 AND movie_id=$2', [req.user.id, id]);
    await recalcRating(q, id);
  });
  res.json({ score: null, ...(await ratingResult(id)) });
});

movies.get('/:id/comments', optionalAuth, async (req, res) => {
  const movie = await visibleMovie(req.params.id, req.user);
  const items = await rows(
    `SELECT c.id, c.parent_id AS "parentId", c.body, c.created_at AS "createdAt", c.updated_at AS "updatedAt",
       u.id AS "userId", trim(u.first_name || ' ' || u.last_name) AS author, u.avatar_url AS "avatarUrl",
       (SELECT score FROM ratings r WHERE r.user_id=u.id AND r.movie_id=c.movie_id) AS score
     FROM comments c JOIN users u ON u.id=c.user_id WHERE c.movie_id=$1 AND NOT c.is_hidden ORDER BY c.created_at DESC LIMIT 500`,
    [movie.id],
  );
  res.json({ items });
});

const commentLimiter = rateLimit({ windowMs: 60000, limit: 5, skip: () => config.isTest, message: { error: 'Juda tez yozyapsiz. Bir daqiqa kuting' } });

movies.post('/:id/comments', commentLimiter, requireAuth, requireVerified, async (req, res) => {
  const movie = await visibleMovie(req.params.id, req.user);
  const data = parse(z.object({ body: commentBody, parentId: z.number().int().positive().nullish() }), req.body);
  await checkSpam(req.user.id, data.body);
  let parent = null;
  if (data.parentId) {
    parent = await one('SELECT id, user_id, parent_id FROM comments WHERE id=$1 AND movie_id=$2 AND NOT is_hidden', [data.parentId, movie.id]);
    if (!parent) throw new HttpError(404, 'Javob yozilayotgan izoh topilmadi', 'NOT_FOUND');
  }
  // javoblar bir daraja: javobga javob ham asosiy izoh ostiga tushadi
  const created = await one('INSERT INTO comments (movie_id, user_id, parent_id, body) VALUES ($1,$2,$3,$4) RETURNING id', [movie.id, req.user.id, parent ? parent.parent_id || parent.id : null, data.body]);
  if (parent && parent.user_id !== req.user.id) {
    await query(
      `INSERT INTO notifications (user_id, type, title, body, link)
       SELECT $1, 'reply', $2, $3, '/movies/' || slug FROM movies WHERE id=$4`,
      [parent.user_id, `${req.user.first_name} izohingizga javob yozdi`, data.body.slice(0, 140), movie.id],
    );
  }
  res.status(201).json({ id: created.id });
});
