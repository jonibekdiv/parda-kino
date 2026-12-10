// Bot foydalanuvchilariga ommaviy xabar (yangi kino va e'lonlar)
import { rows } from '../db/index.js';
import { findMovie } from '../bot/service.js';
import { sendMovie, HTML } from '../bot/cards.js';
import { t, escapeHtml } from '../bot/texts.js';

const BATCH = 20; // Telegram sekundiga ~30 xabarga ruxsat beradi
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function broadcast(send) {
  const users = await rows('SELECT telegram_id::text AS id, lang FROM bot_users ORDER BY last_seen_at DESC LIMIT 500');
  let sent = 0;
  for (let i = 0; i < users.length; i += BATCH) {
    // botni bloklagan foydalanuvchi qolganlarga xalaqit bermaydi
    const results = await Promise.allSettled(users.slice(i, i + BATCH).map((u) => send(u.id, u.lang)));
    sent += results.filter((r) => r.status === 'fulfilled').length;
    if (i + BATCH < users.length) await pause(1000);
  }
  return { sent, total: users.length };
}

export async function announceMovie(telegram, movieId, botUsername) {
  const movie = await findMovie(movieId);
  if (!movie) return { sent: 0, total: 0 };
  return broadcast((chatId, lang) => sendMovie(telegram, chatId, movie, lang, { header: t(lang, 'newMovie'), botUsername }));
}

export const announceText = (telegram, text) => broadcast((chatId, lang) => telegram.sendMessage(chatId, `${t(lang, 'announcement')}\n\n${escapeHtml(text)}`, HTML));
