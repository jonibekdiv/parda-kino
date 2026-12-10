// Kino so'rovlari: sayt API, bot va SEO shu yerdan foydalanadi
import { rows, one } from '../db/index.js';

export const CARD = `
  m.id, m.slug, m.title, m.original_title AS "originalTitle", m.year, m.country, m.languages, m.is_translated AS "isTranslated",
  m.age_rating AS "ageRating", m.duration_min AS "durationMin",m.imdb_rating::float AS "imdbRating", m.rating_avg::float AS "ratingAvg", m.rating_count AS "ratingCount",
  m.poster_url AS "posterUrl", m.backdrop_url AS "backdropUrl", m.views, m.downloads, m.is_hidden AS "isHidden", m.created_at AS "createdAt",
  m.description_uz AS "descriptionUz", m.description_ru AS "descriptionRu", m.description_en AS "descriptionEn",
  COALESCE((SELECT json_agg(json_build_object('id', g.id, 'slug', g.slug, 'uz', g.name_uz, 'ru', g.name_ru, 'en', g.name_en) ORDER BY g.id)
    FROM movie_genres mg JOIN genres g ON g.id = mg.genre_id WHERE mg.movie_id = m.id), '[]') AS genres`;

const TRENDING = `(SELECT count(*) FROM views_log v WHERE v.movie_id = m.id AND v.created_at > now() - interval '7 days')`;

// ORDER BY faqat shu ro'yxatdan olinadi, foydalanuvchi matni SQL'ga qo'shilmaydi
export const SORTS = {
  newest: 'm.year DESC, m.created_at DESC',
  added: 'm.created_at DESC',
  popular: 'm.rating_count DESC, m.views DESC',
  views: 'm.views DESC',
  rating: 'GREATEST(m.rating_avg, COALESCE(m.imdb_rating, 0)) DESC',
  trending: `${TRENDING} DESC, m.views DESC`,
};

/** Bir nechta filtr bir vaqtda ishlaydi, hammasi parametrli */
export async function listMovies(f = {}, { includeHidden = false } = {}) {
  const where = [];
  const params = [];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replaceAll('?', `$${params.length}`));
  };
  if (!includeHidden) where.push('NOT m.is_hidden');
  if (f.q) {
    params.push(`%${f.q.replace(/[\\%_]/g, '\\$&')}%`);
    let match = `m.title ILIKE $${params.length} OR m.original_title ILIKE $${params.length}`;
    // faqat raqam yozilsa, kino kodi bo'yicha ham qidiriladi
    if (/^\d{1,9}$/.test(f.q)) {
      params.push(Number(f.q));
      match += ` OR m.id = $${params.length}`;
    }
    where.push(`(${match})`);
  }
  if (f.genre) add('EXISTS (SELECT 1 FROM movie_genres mg JOIN genres g ON g.id = mg.genre_id WHERE mg.movie_id = m.id AND g.slug = ?)', f.genre);
  if (f.year) add('m.year = ?', f.year);
  if (f.country) add('m.country = ?', f.country);
  if (f.language) add('(? = ANY(m.languages) OR EXISTS (SELECT 1 FROM subtitles s WHERE s.movie_id = m.id AND s.lang = ?))', f.language);
  if (f.translated) where.push('m.is_translated');
  if (f.recommended) where.push('m.is_recommended');
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limit = f.limit || 20;
  const page = f.page || 1;
  const { total } = await one(`SELECT count(*)::int AS total FROM movies m ${clause}`, params);
  const items = await rows(
    `SELECT ${CARD} FROM movies m ${clause} ORDER BY ${SORTS[f.sort] || SORTS.added}, m.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit],
  );
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

export const similarMovies = (movieId, limit = 8) => rows(
  `SELECT ${CARD} FROM movies m
   WHERE m.id <> $1 AND NOT m.is_hidden
   ORDER BY (SELECT count(*) FROM movie_genres a JOIN movie_genres b ON a.genre_id = b.genre_id WHERE a.movie_id = m.id AND b.movie_id = $1) DESC, m.views DESC
   LIMIT $2`,
  [movieId, limit],
);

export const recalcRating = (q, movieId) => q(
  `UPDATE movies SET
     rating_avg = COALESCE((SELECT round(avg(score), 2) FROM ratings WHERE movie_id = $1), 0),
     rating_count = (SELECT count(*) FROM ratings WHERE movie_id = $1)
   WHERE id = $1`,
  [movieId],
);
