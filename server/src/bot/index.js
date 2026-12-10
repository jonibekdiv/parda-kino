// Telegram bot (Telegraf). Sayt bilan bitta database'dan foydalanadi.
import { Telegraf, Markup } from 'telegraf';
import { config } from '../config.js';
import { query, rows, one, tx } from '../db/index.js';
import { consumeToken } from '../lib/auth.js';
import { CARD, listMovies, recalcRating } from '../services/movies.js';
import { loginPending, matchNumber, confirmTelegramLogin, telegramUser, createRequest } from '../services/community.js';
import { registerAdmin, isBotAdmin, editKeyboard } from './admin.js';
import { findMovie, unsubscribedChannels, deliverMovie, siteUrl, linkVideo, addMovieFromTelegram } from './service.js';
import { HTML, mainKeyboard, sendMovie, cardKeyboard, posterUrl } from './cards.js';
import { t, escapeHtml, buttonAction, LANGS } from './texts.js';

const UPLOAD_HELP = `Yangi kino qo'shish: videoni quyidagi izoh bilan yuboring:
Kino nomi | 2024
Tavsif (ixtiyoriy)

Mavjud kinoga fayl bog'lash: izohga "/attach KOD" yozing.`;

const langOf = (ctx) => ctx.state.lang || 'uz';
const say = (ctx, key, vars, extra = {}) => ctx.reply(t(langOf(ctx), key, vars), { ...HTML, ...extra });

const listKeyboard = (items, extra = []) => Markup.inlineKeyboard([
  ...items.map((m) => {
    const rating = m.ratingAvg || m.imdbRating;
    return [Markup.button.callback(`🎬 ${m.title} (${m.year})${rating ? `  ⭐ ${rating.toFixed(1)}` : ''}`, `m:${m.id}`)];
  }),
  ...extra,
]);

async function sendList(ctx, header, filter) {
  const { items } = await listMovies({ ...filter, limit: 10 });
  if (!items.length) return say(ctx, 'empty');
  return ctx.reply(header, { ...HTML, ...listKeyboard(items) });
}

async function showMovie(ctx, id) {
  const movie = await findMovie(id);
  if (!movie) return say(ctx, 'notFound');
  return sendMovie(ctx.telegram, ctx.from.id, movie, langOf(ctx), { botUsername: ctx.botInfo.username });
}

/** Obunani tekshiradi; obuna bo'lsa kinoni yuboradi, aks holda kanallar ro'yxatini ko'rsatadi */
async function requestMovie(ctx, id) {
  const movie = await findMovie(id);
  if (!movie) return say(ctx, 'notFound');
  const missing = await unsubscribedChannels(ctx.telegram, ctx.from.id);
  if (missing.length) {
    return ctx.reply(
      t(langOf(ctx), 'subscribe', { title: movie.title, list: missing.map((c) => `• ${c.title}`).join('\n') }),
      { ...HTML, ...Markup.inlineKeyboard([
        ...missing.map((c) => [Markup.button.url(`➕ ${c.title}`, c.invite_url)]),
        [Markup.button.callback(t(langOf(ctx), 'check'), `d:${movie.id}`)],
      ]) },
    );
  }
  return deliverMovie(ctx.telegram, ctx.from.id, movie);
}

// tugma ma'lumoti 64 baytdan oshmasligi kerak
const shorten = (text) => {
  let result = text;
  while (Buffer.byteLength(result) > 55) result = result.slice(0, -1);
  return result;
};

async function search(ctx, text) {
  const q = text.slice(0, 100);
  // faqat raqam yuborilsa - kino kodi
  if (/^\d{1,9}$/.test(q) && (await findMovie(Number(q)))) {
    await showMovie(ctx, Number(q));
    return requestMovie(ctx, Number(q));
  }
  const { items } = await listMovies({ q, limit: 10 });
  if (items.length) return ctx.reply(t(langOf(ctx), 'results', { q }), { ...HTML, ...listKeyboard(items) });
  return say(ctx, 'nothing', { q }, Markup.inlineKeyboard([Markup.button.callback(t(langOf(ctx), 'requestButton'), `rq:${shorten(q)}`)]));
}

async function sendRandom(ctx) {
  const movie = await one('SELECT id FROM movies WHERE NOT is_hidden ORDER BY random() LIMIT 1');
  return movie ? showMovie(ctx, movie.id) : say(ctx, 'empty');
}

async function sendFavorites(ctx) {
  const items = await rows(
    `SELECT ${CARD} FROM favorites f JOIN users u ON u.id=f.user_id JOIN movies m ON m.id=f.movie_id
     WHERE u.telegram_id=$1 AND NOT m.is_hidden ORDER BY f.created_at DESC LIMIT 20`,
    [ctx.from.id],
  );
  if (!items.length) return say(ctx, 'empty');
  return ctx.reply(t(langOf(ctx), 'favorites'), { ...HTML, ...listKeyboard(items) });
}

async function sendGenres(ctx) {
  const column = { uz: 'name_uz', ru: 'name_ru', en: 'name_en' }[langOf(ctx)];
  const genres = await rows(`SELECT slug, ${column} AS name FROM genres ORDER BY id`);
  return say(ctx, 'pickGenre', {}, Markup.inlineKeyboard(genres.map((g) => Markup.button.callback(g.name, `g:${g.slug}`)), { columns: 2 }));
}

const sendLanguages = (ctx) => say(ctx, 'pickLang', {}, Markup.inlineKeyboard([
  Markup.button.callback('🇺🇿 O‘zbek', 'lang:uz'), Markup.button.callback('🇷🇺 Русский', 'lang:ru'), Markup.button.callback('🇬🇧 English', 'lang:en'),
]));

async function sendProfile(ctx) {
  const stats = await one(
    `SELECT
      (SELECT count(*)::int FROM favorites f JOIN users u ON u.id=f.user_id WHERE u.telegram_id=$1) AS favorites,
      (SELECT count(*)::int FROM ratings r JOIN users u ON u.id=r.user_id WHERE u.telegram_id=$1) AS ratings,
      (SELECT count(*)::int FROM downloads WHERE telegram_id=$1) AS downloads`,
    [ctx.from.id],
  );
  const url = siteUrl('/profile');
  return say(ctx, 'profile', { name: ctx.from.first_name, ...stats }, url ? Markup.inlineKeyboard([Markup.button.url(t(langOf(ctx), 'watch'), url)]) : {});
}

async function request(ctx, title) {
  if (title.length < 2) return say(ctx, 'askRequest');
  const created = await createRequest(await telegramUser(ctx.from), title.slice(0, 150), ctx.telegram);
  return say(ctx, created ? 'requested' : 'requestLimit', { title });
}

async function welcome(ctx) {
  const hint = (await isBotAdmin(ctx.from.id)) ? t(langOf(ctx), 'adminHint') : '';
  return ctx.reply(t(langOf(ctx), 'welcome', { name: ctx.from.first_name }) + hint, { ...HTML, ...mainKeyboard(langOf(ctx)) });
}

export function createBot(token = config.botToken) {
  const bot = new Telegraf(token);
  bot.catch((err, ctx) => console.error('Bot xatosi:', ctx.updateType, err.message));

  bot.use(async (ctx, next) => {
    if (!ctx.from) return;
    if (ctx.inlineQuery) return next();
    if (ctx.chat?.type !== 'private') return;
    // yangi foydalanuvchining tili Telegram sozlamasidan olinadi
    const guess = ['ru', 'en'].includes(ctx.from.language_code) ? ctx.from.language_code : 'uz';
    const user = await one(
      `INSERT INTO bot_users (telegram_id, username, first_name, lang) VALUES ($1,$2,$3,$4)
       ON CONFLICT (telegram_id) DO UPDATE SET username=$2, first_name=$3, last_seen_at=now() RETURNING lang`,
      [ctx.from.id, ctx.from.username ?? null, ctx.from.first_name ?? null, guess],
    );
    ctx.state.lang = user.lang;
    if (await one('SELECT 1 FROM users WHERE telegram_id=$1 AND is_blocked', [ctx.from.id])) return say(ctx, 'blocked');
    return next();
  });

  bot.start(async (ctx) => {
    const payload = ctx.payload || '';
    if (payload.startsWith('movie_')) {
      const id = Number(payload.slice(6));
      await showMovie(ctx, id);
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
      return ctx.reply('✅ Telegram hisobingiz saytga bog\'landi.', mainKeyboard(langOf(ctx)));
    }
    return welcome(ctx);
  });

  registerAdmin(bot);
  bot.help(async (ctx) => {
    const hint = (await isBotAdmin(ctx.from.id)) ? t(langOf(ctx), 'adminHint') : '';
    return ctx.reply(t(langOf(ctx), 'help') + hint, { ...HTML, ...mainKeyboard(langOf(ctx)) });
  });
  bot.command('popular', (ctx) => sendList(ctx, t(langOf(ctx), 'popular'), { sort: 'popular' }));
  bot.command('latest', (ctx) => sendList(ctx, t(langOf(ctx), 'latest'), { sort: 'added' }));
  bot.command('random', sendRandom);
  bot.command('favorites', sendFavorites);
  bot.command('genres', sendGenres);
  bot.command('profile', sendProfile);
  bot.command('lang', sendLanguages);
  bot.command('search', (ctx) => (ctx.payload.trim() ? search(ctx, ctx.payload.trim()) : say(ctx, 'askSearch')));
  bot.command('buyurtma', (ctx) => request(ctx, ctx.payload.trim()));

  const callback = (pattern, handler) => bot.action(pattern, async (ctx) => {
    await ctx.answerCbQuery().catch(() => {});
    return handler(ctx, ctx.match[1]);
  });
  callback(/^login:([a-f0-9]{48})$/, async (ctx, code) => {
    const user = await confirmTelegramLogin(code, ctx.from);
    return ctx.editMessageText(user ? '✅ Tasdiqlandi. Saytga qayting, hisobingiz ochiladi.' : 'Kirish so\'rovi eskirgan. Saytda qaytadan urinib ko\'ring.');
  });
  callback(/^m:(\d{1,9})$/, (ctx, id) => showMovie(ctx, Number(id)));
  callback(/^d:(\d{1,9})$/, (ctx, id) => requestMovie(ctx, Number(id)));
  callback(/^g:([a-z0-9-]{1,60})$/, (ctx, slug) => sendList(ctx, t(langOf(ctx), 'genreList'), { genre: slug }));
  callback(/^rq:(.+)$/, (ctx, title) => request(ctx, title));
  callback(/^lang:(uz|ru|en)$/, async (ctx, lang) => {
    if (!LANGS.includes(lang)) return null;
    await query('UPDATE bot_users SET lang=$1 WHERE telegram_id=$2', [lang, ctx.from.id]);
    ctx.state.lang = lang;
    return ctx.reply(t(lang, 'langSet'), mainKeyboard(lang));
  });

  // sevimli: bosilsa qo'shiladi, yana bosilsa olib tashlanadi
  bot.action(/^fav:(\d{1,9})$/, async (ctx) => {
    const movie = await findMovie(Number(ctx.match[1]));
    if (!movie) return ctx.answerCbQuery(t(langOf(ctx), 'notFound'));
    const user = await telegramUser(ctx.from);
    const removed = await one('DELETE FROM favorites WHERE user_id=$1 AND movie_id=$2 RETURNING movie_id', [user.id, movie.id]);
    if (!removed) await query('INSERT INTO favorites (user_id, movie_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [user.id, movie.id]);
    return ctx.answerCbQuery(t(langOf(ctx), removed ? 'favRemoved' : 'favAdded'));
  });

  // baho: tugmalar 1-10 ga almashadi, tanlangach karta tugmalari qaytadi
  callback(/^rate:(\d{1,9})$/, (ctx, id) => {
    const numbers = Array.from({ length: 10 }, (_, i) => Markup.button.callback(`${i + 1}`, `rs:${id}:${i + 1}`));
    return ctx.editMessageReplyMarkup({ inline_keyboard: [numbers.slice(0, 5), numbers.slice(5)] });
  });
  bot.action(/^rs:(\d{1,9}):([1-9]|10)$/, async (ctx) => {
    const movie = await findMovie(Number(ctx.match[1]));
    if (!movie) return ctx.answerCbQuery(t(langOf(ctx), 'notFound'));
    const score = Number(ctx.match[2]);
    const user = await telegramUser(ctx.from);
    await tx(async (q) => {
      await q('INSERT INTO ratings (user_id, movie_id, score) VALUES ($1,$2,$3) ON CONFLICT (user_id, movie_id) DO UPDATE SET score=$3, updated_at=now()', [user.id, movie.id, score]);
      await recalcRating(q, movie.id);
    });
    await ctx.answerCbQuery(t(langOf(ctx), 'rated', { n: score }));
    return ctx.editMessageReplyMarkup(cardKeyboard(movie, langOf(ctx), ctx.botInfo.username).reply_markup);
  });

  // inline qidiruv: istalgan chatda "@bot_nomi kino" (BotFather'da /setinline yoqilgan bo'lishi kerak)
  bot.on('inline_query', async (ctx) => {
    const q = ctx.inlineQuery.query.trim().slice(0, 100);
    const { items } = await listMovies({ q: q || undefined, sort: 'popular', limit: 20 });
    return ctx.answerInlineQuery(items.map((m) => ({
      type: 'article',
      id: String(m.id),
      title: `${m.title} (${m.year})`,
      description: m.genres.map((g) => g.uz).join(', '),
      thumbnail_url: posterUrl(m) ?? undefined,
      input_message_content: { message_text: `🎬 <b>${escapeHtml(m.title)}</b> (${m.year})\n🔢 Kod: <code>${m.id}</code>`, ...HTML },
      reply_markup: { inline_keyboard: [[{ text: '🎬 Botda ochish', url: `https://t.me/${ctx.botInfo.username}?start=movie_${m.id}` }]] },
    })), { cache_time: 60 });
  });

  // Admin video yuboradi: izohda "Nomi | yil" - yangi kino, "/attach KOD" - mavjud kinoga bog'lash
  bot.on(['video', 'document'], async (ctx) => {
    if (!(await isBotAdmin(ctx.from.id))) return ctx.reply('Kino qo\'shish faqat adminlar uchun.');
    const media = ctx.message.video || ctx.message.document;
    if (ctx.message.document && !media.mime_type?.startsWith('video/')) return ctx.reply('Faqat video fayl yuboring.');
    const caption = (ctx.message.caption || '').trim();
    const attach = /^\/attach\s+(\d{1,9})/.exec(caption);
    if (!attach && (!caption || /^[/|]/.test(caption))) return ctx.reply(UPLOAD_HELP);

    const movie = attach ? await linkVideo(Number(attach[1]), media) : await addMovieFromTelegram(media, caption);
    if (!movie) return ctx.reply('Bunday kodli kino yo\'q.');
    const status = attach ? 'kinosiga fayl bog\'landi' : movie.created ? 'saytga qo\'shildi' : 'allaqachon qo\'shilgan';
    await ctx.reply([
      `✅ "${movie.title}" ${status}.`,
      `🔢 Kod: ${movie.id}`,
      movie.onSite ? '▶ Saytda ham ijro etiladi.' : '⚠ Fayl 20 MB dan katta: botda yuboriladi, saytda ijro etilmaydi.',
      siteUrl(`/movies/${movie.slug}`) ?? '',
    ].join('\n'));
    if (attach || !movie.created) return null;
    await ctx.reply('Janr va yosh chegarasini tanlang, keyin hammaga xabar yuboring:', await editKeyboard(movie.id));
    return null;
  });

  bot.on('text', async (ctx) => {
    const text = ctx.message.text.trim();
    const actions = {
      search: () => say(ctx, 'askSearch'),
      random: () => sendRandom(ctx),
      popular: () => sendList(ctx, t(langOf(ctx), 'popular'), { sort: 'popular' }),
      latest: () => sendList(ctx, t(langOf(ctx), 'latest'), { sort: 'added' }),
      favorites: () => sendFavorites(ctx),
      genres: () => sendGenres(ctx),
      request: () => say(ctx, 'askRequest'),
      lang: () => sendLanguages(ctx),
    };
    const action = buttonAction(text);
    if (action) return actions[action]();
    if (text.startsWith('/')) return say(ctx, 'help');
    return search(ctx, text);
  });

  return bot;
}

const COMMANDS = {
  uz: [['start', 'Boshlash'], ['search', 'Kino qidirish'], ['random', 'Tasodifiy kino'], ['popular', 'Mashhur kinolar'], ['latest', 'Yangi kinolar'], ['favorites', 'Sevimlilar'], ['genres', 'Janrlar'], ['buyurtma', 'Kino buyurtma qilish'], ['profile', 'Profilim'], ['lang', 'Tilni almashtirish'], ['help', 'Yordam']],
  ru: [['start', 'Начать'], ['search', 'Поиск фильма'], ['random', 'Случайный фильм'], ['popular', 'Популярные'], ['latest', 'Новинки'], ['favorites', 'Избранное'], ['genres', 'Жанры'], ['buyurtma', 'Заказать фильм'], ['profile', 'Профиль'], ['lang', 'Сменить язык'], ['help', 'Помощь']],
  en: [['start', 'Start'], ['search', 'Search'], ['random', 'Random movie'], ['popular', 'Popular'], ['latest', 'New movies'], ['favorites', 'Favorites'], ['genres', 'Genres'], ['buyurtma', 'Request a film'], ['profile', 'Profile'], ['lang', 'Language'], ['help', 'Help']],
};

/** "/" bosilganda chiqadigan buyruqlar menyusi */
export async function setCommands(telegram) {
  const list = (lang) => COMMANDS[lang].map(([command, description]) => ({ command, description }));
  await telegram.setMyCommands(list('uz'));
  await telegram.setMyCommands(list('ru'), { language_code: 'ru' });
  await telegram.setMyCommands(list('en'), { language_code: 'en' });
}

export async function startBot() {
  if (!config.botToken) {
    console.log('BOT_TOKEN yo\'q: Telegram bot ishga tushirilmadi');
    return null;
  }
  const bot = createBot();
  setCommands(bot.telegram).catch((e) => console.error('setMyCommands:', e.message));
  // launch() bot to'xtaguncha tugamaydi, shuning uchun kutilmaydi
  bot.launch().catch((e) => console.error('Bot ishga tushmadi:', e.message));
  console.log('Telegram bot ishga tushdi');
  return bot;
}
