// Botdagi admin panel. Holat xotirada saqlanmaydi (serverless): hammasi tugma ma'lumotida.
import { Markup } from 'telegraf';
import { config } from '../config.js';
import { query, rows, one } from '../db/index.js';
import { listMovies } from '../services/movies.js';
import { siteUrl } from './service.js';
import { announceMovie, announceText } from '../services/broadcast.js';
import { setRequestStatus } from '../services/community.js';

export const isBotAdmin = async (telegramId) => config.adminTelegramIds.includes(String(telegramId))
  || !!(await one("SELECT 1 FROM users WHERE telegram_id=$1 AND role='admin' AND NOT is_blocked", [telegramId]));

const button = (text, data) => Markup.button.callback(text, data);
const back = [button('⬅ Orqaga', 'a:home')];

async function homeView() {
  const s = await one(`SELECT
    (SELECT count(*)::int FROM users) AS users, (SELECT count(*)::int FROM bot_users) AS bot,
    (SELECT count(*)::int FROM movies) AS movies, (SELECT count(*)::int FROM downloads) AS downloads,
    (SELECT count(*)::int FROM reports WHERE status='open') AS reports`);
  const keyboard = [[button('🎬 Kinolar', 'a:list:1'), button('📢 Kanallar', 'a:channels')], [button('➕ Kino qo\'shish', 'a:add'), button('📣 E\'lon', 'a:notice')], [button('📝 Buyurtmalar', 'a:requests')]];
  const url = siteUrl('/admin');
  if (url) keyboard.push([Markup.button.url('🌐 Saytdagi to\'liq panel', url)]);
  return [`🛠 Boshqaruv paneli\n\n👤 Sayt foydalanuvchilari: ${s.users}\n🤖 Bot foydalanuvchilari: ${s.bot}\n🎬 Kinolar: ${s.movies}\n📥 Yuklab olishlar: ${s.downloads}\n🚩 Ochiq shikoyatlar: ${s.reports}`, keyboard];
}

async function listView(page) {
  const { items, pages } = await listMovies({ page, limit: 8 }, { includeHidden: true });
  const keyboard = items.map((m) => [button(`${m.isHidden ? '🙈 ' : ''}${m.id}. ${m.title}`, `a:movie:${m.id}`)]);
  const nav = [];
  if (page > 1) nav.push(button('◀', `a:list:${page - 1}`));
  if (page < pages) nav.push(button('▶', `a:list:${page + 1}`));
  return [`Kinolar (${page}/${pages}). Raqam - kino kodi:`, [...keyboard, nav, back]];
}

async function movieView(id) {
  const m = await one('SELECT id, title, year, views, downloads, is_hidden, telegram_file_id FROM movies WHERE id=$1', [id]);
  if (!m) return ['Bu kino topilmadi.', [back]];
  const file = m.telegram_file_id ? 'bor' : `yo'q (video yuborib, izohga /attach ${m.id} yozing)`;
  const text = `🎬 ${m.title} (${m.year})\n🔢 Kod: ${m.id}\n👁 ${m.views}   📥 ${m.downloads}\nHolat: ${m.is_hidden ? 'yashirin' : 'ochiq'}\nTelegram fayli: ${file}`;
  return [text, [[button(m.is_hidden ? '👁 Ko\'rsatish' : '🙈 Yashirish', `a:toggle:${m.id}`), button('🗑 O\'chirish', `a:ask:${m.id}`)], [button('⬅ Ro\'yxat', 'a:list:1')]]];
}

async function channelsView() {
  const channels = await rows('SELECT id, title, is_active FROM channels ORDER BY id');
  const keyboard = channels.map((c) => [button(`${c.is_active ? '✅' : '⛔'} ${c.title}`, `a:chtoggle:${c.id}`), button('🗑', `a:chdelete:${c.id}`)]);
  return [`Majburiy obuna kanallari: ${channels.length}\n\nQo'shish:\n/addchannel @kanal_nomi\n\nAvval botni kanalga administrator qiling.`, [...keyboard, back]];
}

async function requestsView() {
  const items = await rows("SELECT id, title FROM requests WHERE status='new' ORDER BY created_at LIMIT 8");
  const keyboard = items.map((r) => [button(`✅ ${r.title.slice(0, 40)}`, `a:reqadd:${r.id}`), button('✖', `a:reqno:${r.id}`)]);
  const text = items.length ? 'Yangi kino buyurtmalari.\n✅ - qo\'shildi, ✖ - rad etish (muallifga xabar boradi):' : 'Yangi buyurtma yo\'q.';
  return [text, [...keyboard, back]];
}

/** Yangi yuklangan kinoni shu yerning o'zida tahrirlash: janrlar, yosh chegarasi, hammaga xabar */
export async function editKeyboard(movieId) {
  const genres = await rows('SELECT g.id, g.name_uz, EXISTS(SELECT 1 FROM movie_genres mg WHERE mg.genre_id=g.id AND mg.movie_id=$1) AS picked FROM genres g ORDER BY g.id', [movieId]);
  const movie = await one('SELECT age_rating FROM movies WHERE id=$1', [movieId]);
  const genreButtons = genres.map((g) => button(`${g.picked ? '✅ ' : ''}${g.name_uz}`, `a:g:${movieId}:${g.id}`));
  const lines = [];
  for (let i = 0; i < genreButtons.length; i += 2) lines.push(genreButtons.slice(i, i + 2));
  lines.push([0, 6, 12, 16, 18].map((age) => button(`${movie?.age_rating === age ? '✅' : ''}${age ? `${age}+` : '0'}`, `a:age:${movieId}:${age}`)));
  lines.push([button('📣 Hammaga xabar berish', `a:announce:${movieId}`)]);
  return Markup.inlineKeyboard(lines);
}

const STATIC = {
  add: 'Yangi kino qo\'shish: videoni shu izoh bilan yuboring:\n\nKino nomi | 2024\nTavsif (ixtiyoriy)',
  notice: 'Barcha foydalanuvchilarga e\'lon yuborish:\n\n/elon E\'lon matni',
};

export function registerAdmin(bot) {
  const guard = (handler) => async (ctx) => {
    if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});
    if (!(await isBotAdmin(ctx.from.id))) return ctx.reply('Bu bo\'lim faqat adminlar uchun.');
    return handler(ctx);
  };
  const show = async (ctx, [text, keyboard]) => {
    const markup = Markup.inlineKeyboard(keyboard);
    if (!ctx.callbackQuery) return ctx.reply(text, markup);
    return ctx.editMessageText(text, markup).catch(() => ctx.reply(text, markup));
  };
  const action = (name, view) => bot.action(new RegExp(`^a:${name}:(\\d{1,9})$`), guard(async (ctx) => show(ctx, await view(Number(ctx.match[1])))));

  const refresh = async (ctx, movieId) => ctx.editMessageReplyMarkup((await editKeyboard(movieId)).reply_markup).catch(() => {});
  bot.action(/^a:g:(\d{1,9}):(\d{1,9})$/, guard(async (ctx) => {
    const [movieId, genreId] = [Number(ctx.match[1]), Number(ctx.match[2])];
    const removed = await one('DELETE FROM movie_genres WHERE movie_id=$1 AND genre_id=$2 RETURNING movie_id', [movieId, genreId]);
    if (!removed) await query('INSERT INTO movie_genres (movie_id, genre_id) SELECT m.id, g.id FROM movies m, genres g WHERE m.id=$1 AND g.id=$2 ON CONFLICT DO NOTHING', [movieId, genreId]);
    return refresh(ctx, movieId);
  }));
  bot.action(/^a:age:(\d{1,9}):(0|6|12|16|18)$/, guard(async (ctx) => {
    await query('UPDATE movies SET age_rating=$1, updated_at=now() WHERE id=$2', [Number(ctx.match[2]), Number(ctx.match[1])]);
    return refresh(ctx, Number(ctx.match[1]));
  }));
  bot.action(/^a:announce:(\d{1,9})$/, guard(async (ctx) => {
    // tugma olib tashlanadi - ikki marta yuborilmasin
    await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
    const { sent, total } = await announceMovie(ctx.telegram, Number(ctx.match[1]), ctx.botInfo.username);
    return ctx.reply(`📣 Xabar yuborildi: ${sent} / ${total}`);
  }));

  bot.command('admin', guard(async (ctx) => show(ctx, await homeView())));
  bot.action('a:home', guard(async (ctx) => show(ctx, await homeView())));
  bot.action('a:channels', guard(async (ctx) => show(ctx, await channelsView())));
  bot.action(/^a:(add|notice)$/, guard((ctx) => show(ctx, [STATIC[ctx.match[1]], [back]])));
  bot.action('a:requests', guard(async (ctx) => show(ctx, await requestsView())));
  action('reqadd', async (id) => {
    await setRequestStatus(id, 'added');
    return requestsView();
  });
  action('reqno', async (id) => {
    await setRequestStatus(id, 'rejected');
    return requestsView();
  });
  action('list', listView);
  action('movie', movieView);
  action('toggle', async (id) => {
    await query('UPDATE movies SET is_hidden = NOT is_hidden, updated_at=now() WHERE id=$1', [id]);
    return movieView(id);
  });
  // o'chirish ikki bosqichli: avval tasdiq so'raladi
  action('ask', async (id) => ['Kino butunlay o\'chirilsinmi? Izoh va baholar ham o\'chadi.', [[button('Ha, o\'chirilsin', `a:delete:${id}`), button('Yo\'q', `a:movie:${id}`)]]]);
  action('delete', async (id) => {
    await query('DELETE FROM movies WHERE id=$1', [id]);
    return listView(1);
  });
  action('chtoggle', async (id) => {
    await query('UPDATE channels SET is_active = NOT is_active WHERE id=$1', [id]);
    return channelsView();
  });
  action('chdelete', async (id) => {
    await query('DELETE FROM channels WHERE id=$1', [id]);
    return channelsView();
  });

  bot.command('addchannel', guard(async (ctx) => {
    const name = ctx.payload.trim().replace(/^https:\/\/t\.me\//, '').replace(/^@?/, '@');
    if (!/^@\w{4,}$/.test(name)) return ctx.reply('Masalan: /addchannel @kanal_nomi\n(Yopiq kanalni saytdagi admin panelda qo\'shing.)');
    let chat;
    try {
      chat = await ctx.telegram.getChat(name);
      const me = await ctx.telegram.getChatMember(name, ctx.botInfo.id);
      if (me.status !== 'administrator') throw new Error('not admin');
    } catch {
      return ctx.reply(`${name} topilmadi yoki bot u yerda administrator emas.`);
    }
    await query('INSERT INTO channels (chat_id, title, invite_url) VALUES ($1,$2,$3) ON CONFLICT (chat_id) DO UPDATE SET title=$2, is_active=TRUE', [name, chat.title, `https://t.me/${name.slice(1)}`]);
    return show(ctx, await channelsView());
  }));

  bot.command('elon', guard(async (ctx) => {
    const text = ctx.payload.trim().slice(0, 1000);
    if (text.length < 2) return ctx.reply(STATIC.notice);
    const sent = await query("INSERT INTO notifications (user_id, type, title, body) SELECT id, 'announcement', 'E''lon', $1 FROM users RETURNING id", [text]);
    const telegram = await announceText(ctx.telegram, text);
    return ctx.reply(`✅ E'lon yuborildi.\n🌐 Sayt bildirishnomalari: ${sent.rows.length}\n✈️ Telegram: ${telegram.sent} / ${telegram.total}`);
  }));
}
