// Botning asosiy mantig'i: Telegram API obyekti tashqaridan beriladi, shuning uchun test qilish oson
import { Markup } from 'telegraf';
import { config } from '../config.js';
import { query, rows, one } from '../db/index.js';
import { CARD } from '../services/movies.js';

export const findMovie = (id) => (Number.isInteger(id) && id > 0 && id < 2147483647
  ? one(`SELECT ${CARD}, m.telegram_file_id AS "fileId", m.download_url AS "downloadUrl" FROM movies m WHERE m.id=$1 AND NOT m.is_hidden`, [id])
  : null);

// Telegram tugmalari localhost havolani qabul qilmaydi
export const siteUrl = (path) => (/localhost|127\.0\.0\.1/.test(config.clientUrl) ? null : config.clientUrl + path);

export const movieText = (m) => [
  `🎬 ${m.title} (${m.year})`,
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
    await telegram.sendMessage(userId, `📥 "${movie.title}" ni ruxsat etilgan havoladan yuklab oling:`, Markup.inlineKeyboard([Markup.button.url('Yuklab olish', url)]));
  } else {
    return telegram.sendMessage(userId, 'Bu kino uchun hali fayl biriktirilmagan.');
  }
  const user = await one('SELECT id FROM users WHERE telegram_id=$1', [userId]);
  await query('INSERT INTO downloads (movie_id, user_id, telegram_id) VALUES ($1,$2,$3)', [movie.id, user?.id ?? null, userId]);
  await query('UPDATE movies SET downloads = downloads + 1 WHERE id=$1', [movie.id]);
  return true;
}
