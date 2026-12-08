// Botning asosiy mantig'i: Telegram API obyekti tashqaridan beriladi, shuning uchun test qilish oson
import { Markup } from 'telegraf';
import { config } from '../config.js';
import { query, rows, one } from '../db/index.js';
import { CARD } from '../services/movies.js';
import { savePoster, MAX_STREAM_BYTES } from '../services/telegramFiles.js';
import { slugify } from '../lib/slug.js';

export const findMovie = (id) => (Number.isInteger(id) && id > 0 && id < 2147483647
  ? one(`SELECT ${CARD}, m.telegram_file_id AS "fileId", m.download_url AS "downloadUrl" FROM movies m WHERE m.id=$1 AND NOT m.is_hidden`, [id])
  : null);

// Telegram tugmalari localhost havolani qabul qilmaydi
export const siteUrl = (path) => (/localhost|127\.0\.0\.1/.test(config.clientUrl) ? null : config.clientUrl + path);

/** Videoni kinoga bog'laydi. 20 MB gacha bo'lsa saytda ham "Telegram" manbasi sifatida ijro etiladi. */
export async function linkVideo(movieId, media) {
  const movie = await one('UPDATE movies SET telegram_file_id=$1, updated_at=now() WHERE id=$2 RETURNING id, slug, title', [media.file_id, movieId]);
  if (!movie) return null;
  const onSite = !!media.file_size && media.file_size <= MAX_STREAM_BYTES;
  await query("DELETE FROM video_sources WHERE movie_id=$1 AND quality='Telegram'", [movie.id]);
  if (onSite) await query("INSERT INTO video_sources (movie_id, quality, url) VALUES ($1,'Telegram',$2)", [movie.id, `/api/stream/${movie.id}`]);
  return { ...movie, onSite };
}

/** Botga yuborilgan videodan saytda yangi kino yaratadi. Izoh: "Nomi | yil", keyingi qatorlar - tavsif. */
export async function addMovieFromTelegram(media, caption) {
  const existing = await one('SELECT id FROM movies WHERE telegram_file_id=$1', [media.file_id]);
  if (existing) return { ...(await linkVideo(existing.id, media)), created: false };
  const [first, ...rest] = caption.split('\n');
  const [name, yearText] = first.split('|').map((part) => part.trim());
  const title = name.slice(0, 200);
  const year = /^(18|19|20)\d{2}$/.test(yearText || '') ? Number(yearText) : new Date().getFullYear();
  const base = slugify(`${title}-${year}`);
  const slug = (await one('SELECT 1 FROM movies WHERE slug=$1', [base])) ? `${base}-${Date.now().toString(36)}` : base;
  let poster = null;
  if (media.thumbnail) poster = await savePoster(media.thumbnail.file_id).catch(() => null);
  const row = await one(
    'INSERT INTO movies (slug, title, year, duration_min, description_uz, poster_url) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
    [slug, title, year, Math.ceil((media.duration || 0) / 60), rest.join('\n').trim().slice(0, 5000), poster],
  );
  await query("INSERT INTO notifications (user_id, type, title, body, link) SELECT id, 'new_movie', 'Yangi kino qo''shildi', $1, $2 FROM users", [title, `/movies/${slug}`]);
  return { ...(await linkVideo(row.id, media)), created: true };
}

export const movieText = (m) => [
  `🎬 ${m.title} (${m.year})`,
  `🔢 Kod: ${m.id}`,
  m.genres.map((g) => g.uz).join(', '),
  `⭐ ${m.ratingAvg || m.imdbRating || '—'}   👁 ${m.views}   ⏱ ${m.durationMin} daqiqa`,
  '',
  (m.descriptionUz || m.descriptionEn).slice(0, 700),
].join('\n');

const SUBSCRIBED = ['creator', 'administrator', 'member'];

/** Foydalanuvchi obuna bo'lmagan faol kanallar. Tekshirib bo'lmasa (bot admin emas) obuna yo'q deb hisoblanadi. */
export async function unsubscribedChannels(telegram, userId) {
  const channels = await rows('SELECT chat_id, title, invite_url FROM channels WHERE is_active ORDER BY id');
  const missing = [];
  for (const channel of channels) {
    try {
      const member = await telegram.getChatMember(channel.chat_id, userId);
      if (!SUBSCRIBED.includes(member.status) && !(member.status === 'restricted' && member.is_member)) missing.push(channel);
    } catch (err) {
      console.error(`Obunani tekshirib bo'lmadi (${channel.chat_id}). Bot kanalda admin ekanini tekshiring:`, err.message);
      missing.push(channel);
    }
  }
  return missing;
}

export async function deliverMovie(telegram, userId, movie) {
  if (movie.fileId) {
    const extra = { caption: `🎬 ${movie.title} (${movie.year})` };
    try {
      await telegram.sendVideo(userId, movie.fileId, extra);
    } catch {
      // fayl "document" sifatida yuklangan bo'lishi mumkin
      await telegram.sendDocument(userId, movie.fileId, extra);
    }
  } else if (movie.downloadUrl) {
    const url = movie.downloadUrl.startsWith('/') ? siteUrl(movie.downloadUrl) : movie.downloadUrl;
    if (!url) return telegram.sendMessage(userId, 'Fayl havolasi faqat internetga joylangan saytda ishlaydi.');
    try {
      // Telegram videoni havoladan o'zi oladi; muvaffaqiyatli bo'lsa file_id eslab qolinadi
      const sent = await telegram.sendVideo(userId, url, { caption: `🎬 ${movie.title} (${movie.year})` });
      const fileId = sent?.video?.file_id ?? sent?.document?.file_id;
      if (fileId) await query('UPDATE movies SET telegram_file_id=$1 WHERE id=$2', [fileId, movie.id]);
    } catch {
      await telegram.sendMessage(userId, `📥 "${movie.title}" ni ruxsat etilgan havoladan yuklab oling:`, Markup.inlineKeyboard([Markup.button.url('Yuklab olish', url)]));
    }
  } else {
    return telegram.sendMessage(userId, 'Bu kino uchun hali fayl biriktirilmagan.');
  }
  const user = await one('SELECT id FROM users WHERE telegram_id=$1', [userId]);
  await query('INSERT INTO downloads (movie_id, user_id, telegram_id) VALUES ($1,$2,$3)', [movie.id, user?.id ?? null, userId]);
  await query('UPDATE movies SET downloads = downloads + 1 WHERE id=$1', [movie.id]);
  return true;
}
