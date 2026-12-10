// Telegram bot (Telegraf). Sayt bilan bitta database'dan foydalanadi.
import { Telegraf, Markup } from 'telegraf';
import { config } from '../config.js';
import { query, rows, one } from '../db/index.js';
import { consumeToken } from '../lib/auth.js';
import { listMovies } from '../services/movies.js';
import { registerAdmin, isBotAdmin } from './admin.js';
import { loginPending, matchNumber, confirmTelegramLogin } from '../services/community.js';
import { findMovie, unsubscribedChannels, deliverMovie, movieText, siteUrl, linkVideo, addMovieFromTelegram } from './service.js';

const HELP = `Parda boti buyruqlari:
/search nom - kino qidirish
/genres - janr bo'yicha
/popular - mashhur kinolar
/latest - yangi kinolar
/profile - profilim
/help - yordam

🔢 Kino kodini yuboring (masalan: 2) - kinoni darhol olasiz.
Kino nomini yozsangiz, qidiraman.`;

const UPLOAD_HELP = `Yangi kino qo'shish: videoni quyidagi izoh bilan yuboring:
Kino nomi | 2024
Tavsif (ixtiyoriy)

Mavjud kinoga fayl bog'lash: izohga "/attach KOD" yozing.`;

const listKeyboard = (items) => Markup.inlineKeyboard(items.map((m) => [Markup.button.callback(`${m.title} (${m.year})`, `m:${m.id}`)]));

async function sendList(ctx, title, filter) {
  const { items } = await listMovies({ ...filter, limit: 10 });
  if (!items.length) return ctx.reply('Hech narsa topilmadi. Boshqa nom bilan urinib ko\'ring.');
  return ctx.reply(title, listKeyboard(items));
}

async function sendCard(ctx, id) {
  const movie = await findMovie(id);
  if (!movie) return ctx.reply('Bu kino topilmadi.');
  const buttons = [[Markup.button.callback('📥 Yuklab olish', `d:${movie.id}`)]];
  const url = siteUrl(`/movies/${movie.slug}`);
  if (url) buttons.push([Markup.button.url('🌐 Saytda ko\'rish', url)]);
  return ctx.reply(movieText(movie), Markup.inlineKeyboard(buttons));
}

/** Obunani tekshiradi; obuna bo'lsa kinoni yuboradi, aks holda kanallar ro'yxatini ko'rsatadi */
async function requestMovie(ctx, id) {
  const movie = await findMovie(id);
  if (!movie) return ctx.reply('Bu kino topilmadi.');
  const missing = await unsubscribedChannels(ctx.telegram, ctx.from.id);
  if (missing.length) {
    return ctx.reply(
      `"${movie.title}" ni olish uchun quyidagi kanallarga obuna bo'ling:\n\n${missing.map((c) => `• ${c.title}`).join('\n')}\n\nObuna bo'lgach "Obunani tekshirish" tugmasini bosing.`,
      Markup.inlineKeyboard([
        ...missing.map((c) => [Markup.button.url(`➕ ${c.title}`, c.invite_url)]),
        [Markup.button.callback('✅ Obunani tekshirish', `d:${movie.id}`)],
      ]),
    );
  }
  return deliverMovie(ctx.telegram, ctx.from.id, movie);
}

export function createBot(token = config.botToken) {
  const bot = new Telegraf(token);
  bot.catch((err, ctx) => console.error('Bot xatosi:', ctx.updateType, err.message));

  bot.use(async (ctx, next) => {
    if (!ctx.from || ctx.chat?.type !== 'private') return;
    await query(
      `INSERT INTO bot_users (telegram_id, username, first_name) VALUES ($1,$2,$3)
       ON CONFLICT (telegram_id) DO UPDATE SET username=$2, first_name=$3, last_seen_at=now()`,
      [ctx.from.id, ctx.from.username ?? null, ctx.from.first_name ?? null],
    );
    if (await one('SELECT 1 FROM users WHERE telegram_id=$1 AND is_blocked', [ctx.from.id])) return ctx.reply('Hisobingiz bloklangan.');
    return next();
  });

  bot.start(async (ctx) => {
    const payload = ctx.payload || '';
    if (payload.startsWith('movie_')) {
      const id = Number(payload.slice(6));
      await sendCard(ctx, id);
      return requestMovie(ctx, id);
    }
    if (payload.startsWith('login_')) {
      const code = payload.slice(6);
      if (!/^[a-f0-9]{48}$/.test(code) || !(await loginPending(code))) return ctx.reply('Kirish havolasi eskirgan. Saytda qaytadan "Telegram orqali kirish" ni bosing.');
      return ctx.reply(
        `🔐 Saytga kirish so'rovi\n\nSaytda ko'rinayotgan raqam: ${matchNumber(code)}\n\nFaqat o'zingiz hozirgina saytda tugmani bosgan bo'lsangiz va raqam mos kelsa tasdiqlang. Havolani sizga boshqa odam yuborgan bo'lsa, tasdiqlamang.`,
        Markup.inlineKeyboard([Markup.button.callback('✅ Ha, kirishni tasdiqlayman', `login:${code}`)]),
      );
    }
    if (payload.startsWith('link_')) {
      const userId = await consumeToken(payload.slice(5), 'tglink');
      if (!userId) return ctx.reply('Bog\'lash havolasi eskirgan. Saytdagi profildan yangisini oling.');
      await query('UPDATE users SET telegram_id=NULL WHERE telegram_id=$1', [ctx.from.id]);
      await query('UPDATE users SET telegram_id=$1 WHERE id=$2', [ctx.from.id, userId]);
      await query('UPDATE downloads SET user_id=$1 WHERE telegram_id=$2 AND user_id IS NULL', [userId, ctx.from.id]);
      return ctx.reply('✅ Telegram hisobingiz saytga bog\'landi.');
    }
    const adminHint = (await isBotAdmin(ctx.from.id)) ? '\n\n🛠 /admin - boshqaruv paneli' : '';
    return ctx.reply(`Assalomu alaykum, ${ctx.from.first_name}! 🎬\n\n${HELP}${adminHint}`);
  });

  registerAdmin(bot);
  bot.help(async (ctx) => ctx.reply((await isBotAdmin(ctx.from.id)) ? `${HELP}\n\n🛠 /admin - boshqaruv paneli` : HELP));
  bot.command('popular', (ctx) => sendList(ctx, '🔥 Mashhur kinolar:', { sort: 'popular' }));
  bot.command('latest', (ctx) => sendList(ctx, '🆕 Yangi qo\'shilgan kinolar:', { sort: 'added' }));

  bot.command('search', (ctx) => {
    const q = ctx.payload.trim();
    return q ? sendList(ctx, `🔎 "${q}" bo'yicha:`, { q: q.slice(0, 100) }) : ctx.reply('Kino nomini yozing. Masalan: /search Sintel');
  });

  bot.command('genres', async (ctx) => {
    const genres = await rows('SELECT slug, name_uz FROM genres ORDER BY id');
    return ctx.reply('Janrni tanlang:', Markup.inlineKeyboard(genres.map((g) => Markup.button.callback(g.name_uz, `g:${g.slug}`)), { columns: 2 }));
  });

  bot.command('profile', async (ctx) => {
    const user = await one(
      `SELECT first_name, last_name, email,
        (SELECT count(*)::int FROM favorites WHERE user_id=u.id) AS favorites FROM users u WHERE telegram_id=$1`,
      [ctx.from.id],
    );
    const { downloads } = await one('SELECT count(*)::int AS downloads FROM downloads WHERE telegram_id=$1', [ctx.from.id]);
    if (!user) return ctx.reply(`Telegram ID: ${ctx.from.id}\nYuklab olishlar: ${downloads}\n\nSayt hisobingizni bog'lash uchun saytdagi profil sahifasida "Telegramni bog'lash" tugmasini bosing.`);
    return ctx.reply(`👤 ${user.first_name} ${user.last_name}\n${user.email}\nSevimlilar: ${user.favorites}\nYuklab olishlar: ${downloads}`);
  });

  const callback = (pattern, handler) => bot.action(pattern, async (ctx) => {
    await ctx.answerCbQuery().catch(() => {});
    return handler(ctx, ctx.match[1]);
  });
  callback(/^login:([a-f0-9]{48})$/, async (ctx, code) => {
    const user = await confirmTelegramLogin(code, ctx.from);
    return ctx.editMessageText(user ? '✅ Tasdiqlandi. Saytga qayting, hisobingiz ochiladi.' : 'Kirish so\'rovi eskirgan. Saytda qaytadan urinib ko\'ring.');
  });
  callback(/^m:(\d{1,9})$/,(ctx, id) => sendCard(ctx, Number(id)));
  callback(/^d:(\d{1,9})$/, (ctx, id) => requestMovie(ctx, Number(id)));
  callback(/^g:([a-z0-9-]{1,60})$/, (ctx, slug) => sendList(ctx, 'Shu janrdagi kinolar:', { genre: slug }));

  // Admin video yuboradi: izohda "Nomi | yil" - yangi kino, "/attach KOD" - mavjud kinoga bog'lash
  bot.on(['video', 'document'], async (ctx) => {
    if (!(await isBotAdmin(ctx.from.id))) return ctx.reply(`Kino qo'shish faqat adminlar uchun.\n\n${HELP}`);
    const media = ctx.message.video || ctx.message.document;
    if (ctx.message.document && !media.mime_type?.startsWith('video/')) return ctx.reply('Faqat video fayl yuboring.');
    const caption = (ctx.message.caption || '').trim();
    const attach = /^\/attach\s+(\d{1,9})/.exec(caption);
    if (!attach && (!caption || /^[/|]/.test(caption))) return ctx.reply(UPLOAD_HELP);

    const movie = attach ? await linkVideo(Number(attach[1]), media) : await addMovieFromTelegram(media, caption);
    if (!movie) return ctx.reply('Bunday kodli kino yo\'q.');
    const status = attach ? 'kinosiga fayl bog\'landi' : movie.created ? 'saytga qo\'shildi' : 'allaqachon qo\'shilgan';
    return ctx.reply([
      `✅ "${movie.title}" ${status}.`,
      `🔢 Kod: ${movie.id}`,
      movie.onSite ? '▶ Saytda ham ijro etiladi.' : '⚠ Fayl 20 MB dan katta: botda yuboriladi, saytda ijro etilmaydi.',
      siteUrl(`/movies/${movie.slug}`) ?? '',
    ].join('\n'));
  });

  bot.on('text', async (ctx) => {
    const q = ctx.message.text.trim();
    if (q.startsWith('/')) return ctx.reply(HELP);
    // faqat raqam yuborilsa - kino kodi
    if (/^\d{1,9}$/.test(q) && (await findMovie(Number(q)))) {
      await sendCard(ctx, Number(q));
      return requestMovie(ctx, Number(q));
    }
    return sendList(ctx, `🔎 "${q.slice(0, 50)}" bo'yicha:`, { q: q.slice(0, 100) });
  });

  return bot;
}

export async function startBot() {
  if (!config.botToken) {
    console.log('BOT_TOKEN yo\'q: Telegram bot ishga tushirilmadi');
    return null;
  }
  const bot = createBot();
  bot.telegram.setMyCommands(['start', 'search', 'genres', 'popular', 'latest', 'profile', 'help'].map((c) => ({ command: c, description: c })))
    .catch((e) => console.error('setMyCommands:', e.message));
  // launch() bot to'xtaguncha tugamaydi, shuning uchun kutilmaydi
  bot.launch().catch((e) => console.error('Bot ishga tushmadi:', e.message));
  console.log('Telegram bot ishga tushdi');
  return bot;
}
