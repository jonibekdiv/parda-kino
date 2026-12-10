// Chiroyli ko'rinish: pastki klaviatura va posterli kino kartasi
import { Markup } from 'telegraf';
import { config } from '../config.js';
import { t, escapeHtml } from './texts.js';
import { siteUrl } from './service.js';

export const HTML = { parse_mode: 'HTML' };

export const mainKeyboard = (lang) => Markup.keyboard([
  [t(lang, 'btn.search'), t(lang, 'btn.random')],
  [t(lang, 'btn.popular'), t(lang, 'btn.latest')],
  [t(lang, 'btn.favorites'), t(lang, 'btn.genres')],
  [t(lang, 'btn.request'), t(lang, 'btn.lang')],
]).resize();

/** Telegram rasmni internetdan o'zi oladi, shuning uchun to'liq manzil kerak */
export function posterUrl(movie) {
  if (!movie.posterUrl) return null;
  if (movie.posterUrl.startsWith('http')) return movie.posterUrl;
  return siteUrl(movie.posterUrl);
}

export function caption(movie, lang) {
  const description = { uz: movie.descriptionUz, ru: movie.descriptionRu, en: movie.descriptionEn }[lang] || movie.descriptionUz || movie.descriptionEn;
  const rating = movie.ratingAvg || movie.imdbRating;
  const info = [`📅 ${movie.year}`, movie.durationMin ? `⏱ ${movie.durationMin} ${t(lang, 'min')}` : '', movie.ageRating ? `🔞 ${movie.ageRating}+` : ''].filter(Boolean).join('   ');
  return [
    `🎬 <b>${escapeHtml(movie.title)}</b>`,
    '',
    info,
    movie.genres.length ? `🎭 ${escapeHtml(movie.genres.map((g) => g[lang] ?? g.uz).join(', '))}` : '',
    `⭐ ${rating ? rating.toFixed(1) : '—'}   👁 ${movie.views}`,
    description ? `\n<i>${escapeHtml(description.slice(0, 600))}</i>` : '',
    `\n🔢 ${t(lang, 'code')}: <code>${movie.id}</code>`,
  ].filter((line, i) => line || i === 1).join('\n');
}

export function cardKeyboard(movie, lang, botUsername = config.botUsername) {
  const link = `https://t.me/${botUsername}?start=movie_${movie.id}`;
  const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(`🎬 ${movie.title}`)}`;
  const keyboard = [
    [Markup.button.callback(t(lang, 'download'), `d:${movie.id}`)],
    [Markup.button.callback(t(lang, 'fav'), `fav:${movie.id}`), Markup.button.callback(t(lang, 'rate'), `rate:${movie.id}`)],
    [Markup.button.url(t(lang, 'share'), share)],
  ];
  const url = siteUrl(`/movies/${movie.slug}`);
  if (url) keyboard.push([Markup.button.url(t(lang, 'watch'), url)]);
  return Markup.inlineKeyboard(keyboard);
}

/** Posterli karta; rasm yuborilmasa matn ko'rinishida */
export async function sendMovie(telegram, chatId, movie, lang, { header, botUsername } = {}) {
  const text = header ? `${header}\n\n${caption(movie, lang)}` : caption(movie, lang);
  const extra = { ...HTML, ...cardKeyboard(movie, lang, botUsername) };
  const photo = posterUrl(movie);
  if (photo) {
    try {
      return await telegram.sendPhoto(chatId, photo, { caption: text, ...extra });
    } catch (error) {
      if (error.response?.error_code === 403) throw error; // foydalanuvchi botni bloklagan
    }
  }
  return telegram.sendMessage(chatId, text, extra);
}
