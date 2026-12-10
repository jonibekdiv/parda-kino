process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = '';

const { test, before, after } = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const { initDb, closeDb, query, one } = await import('../src/db/index.js');
const { seed } = await import('../src/db/seed.js');
const { findMovie, unsubscribedChannels, deliverMovie, addMovieFromTelegram } = await import('../src/bot/service.js');
const { createApp } = await import('../src/app.js');
const { createBot } = await import('../src/bot/index.js');

before(async () => {
  await initDb();
  await seed();
  await query("INSERT INTO channels (chat_id, title, invite_url) VALUES ('@bir','Bir','https://t.me/bir'), ('@ikki','Ikki','https://t.me/ikki')");
});
after(() => closeDb());

const fakeTelegram = (statuses) => {
  const sent = [];
  return {
    sent,
    async getChatMember(chat) {
      if (!statuses[chat]) throw new Error('bot admin emas');
      return { status: statuses[chat] };
    },
    async sendMessage(...args) { sent.push(['message', ...args]); },
    async sendVideo(...args) { sent.push(['video', ...args]); },
  };
};

test('majburiy obuna: faqat obuna bo\'lmagan kanallar qaytadi', async () => {
  const missing = await unsubscribedChannels(fakeTelegram({ '@bir': 'member', '@ikki': 'left' }), 1);
  assert.deepEqual(missing.map((c) => c.chat_id), ['@ikki']);
  assert.equal((await unsubscribedChannels(fakeTelegram({ '@bir': 'creator', '@ikki': 'administrator' }), 1)).length, 0);
  assert.equal((await unsubscribedChannels(fakeTelegram({}), 1)).length, 2);
});

test('aynan tanlangan kino yuboriladi va tarix saqlanadi', async () => {
  await query("UPDATE movies SET telegram_file_id='FILE123' WHERE slug='sintel-2010'");
  const { id } = await one("SELECT id FROM movies WHERE slug='sintel-2010'");
  const telegram = fakeTelegram({});
  await deliverMovie(telegram, 555, await findMovie(id));
  assert.deepEqual(telegram.sent[0].slice(0, 3), ['video', 555, 'FILE123']);
  const row = await one('SELECT (SELECT count(*)::int FROM downloads WHERE telegram_id=555) AS history, downloads FROM movies WHERE id=$1', [id]);
  assert.deepEqual(row, { history: 1, downloads: 1 });
  assert.equal(await findMovie(999999), null);
});

test('/start movie_ID: obuna bo\'lmagan foydalanuvchiga kanallar ro\'yxati chiqadi', async () => {
  const bot = createBot('1:test');
  bot.botInfo = { id: 1, is_bot: true, username: 'test_bot', first_name: 'T' };
  const calls = [];
  const { Telegram } = await import('telegraf');
  const original = Telegram.prototype.callApi;
  Telegram.prototype.callApi = async function callApi(method, payload) {
    calls.push([method, payload]);
    return method === 'getChatMember' ? { status: 'left' } : { message_id: 1 };
  };
  const { id } = await one("SELECT id FROM movies WHERE slug='sintel-2010'");
  const text = `/start movie_${id}`;
  await bot.handleUpdate({ update_id: 1, message: { message_id: 1, date: 0, text, entities: [{ type: 'bot_command', offset: 0, length: 6 }], chat: { id: 7, type: 'private' }, from: { id: 7, is_bot: false, first_name: 'Vali' } } });
  Telegram.prototype.callApi = original;
  const replies = calls.filter(([m]) => m === 'sendMessage').map(([, p]) => p.text);
  assert.match(replies.at(-1), /obuna bo'ling/);
  assert.ok(!calls.some(([m]) => m === 'sendVideo'));
});

test('admin videosi saytga kino bo\'lib qo\'shiladi va Telegram\'dan uzatiladi', async () => {
  const media = { file_id: 'VIDEO1', file_size: 10, duration: 125 };
  const movie = await addMovieFromTelegram(media, 'Mening filmim | 2024\nQisqa tavsif');
  assert.deepEqual([movie.title, movie.created, movie.onSite], ['Mening filmim', true, true]);
  assert.equal((await addMovieFromTelegram(media, 'Mening filmim | 2024')).created, false);
  const big = await addMovieFromTelegram({ file_id: 'VIDEO2', file_size: 50 * 1024 * 1024 }, 'Katta film');
  assert.equal(big.onSite, false);

  const original = globalThis.fetch;
  const app = createApp().listen(0);
  const base = `http://127.0.0.1:${app.address().port}`;
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith(base)) return original(url, options);
    if (String(url).includes('/getFile')) return Response.json({ ok: true, result: { file_path: 'videos/a.mp4', file_size: 10 } });
    return new Response('0123456789');
  };
  try {
    const part = await fetch(`${base}/api/stream/${movie.id}`, { headers: { Range: 'bytes=2-5' } });
    assert.deepEqual([part.status, part.headers.get('content-range'), await part.text()], [206, 'bytes 2-5/10', '2345']);
    assert.equal((await fetch(`${base}/api/stream/${movie.id}`, { headers: { Range: 'bytes=50-' } })).status, 416);
    assert.equal((await fetch(`${base}/api/stream/999999`)).status, 404);
  } finally {
    globalThis.fetch = original;
    app.close();
  }
});

test('botga kino kodi yozilsa aynan shu kino yuboriladi', async () => {
  await query('UPDATE channels SET is_active=FALSE');
  const bot = createBot('1:test');
  bot.botInfo = { id: 1, is_bot: true, username: 'test_bot', first_name: 'T' };
  const calls = [];
  const { Telegram } = await import('telegraf');
  const original = Telegram.prototype.callApi;
  Telegram.prototype.callApi = async function callApi(method, payload) {
    calls.push([method, payload]);
    return { message_id: 1 };
  };
  const { id } = await one("SELECT id FROM movies WHERE slug='sintel-2010'");
  await bot.handleUpdate({ update_id: 2, message: { message_id: 2, date: 0, text: String(id), chat: { id: 8, type: 'private' }, from: { id: 8, is_bot: false, first_name: 'Vali' } } });
  Telegram.prototype.callApi = original;
  assert.equal(calls.find(([m]) => m === 'sendVideo')[1].video, 'FILE123');
});

test('/admin paneli faqat adminga ochiladi, kinoni yashiradi', async () => {
  await query("UPDATE users SET telegram_id=42 WHERE role='admin'");
  const bot = createBot('1:test');
  bot.botInfo = { id: 1, is_bot: true, username: 'test_bot', first_name: 'T' };
  const calls = [];
  const { Telegram } = await import('telegraf');
  const original = Telegram.prototype.callApi;
  Telegram.prototype.callApi = async function callApi(method, payload) {
    calls.push([method, payload]);
    return { message_id: 1 };
  };
  const from = (id) => ({ id, is_bot: false, first_name: 'A' });
  const command = (id) => bot.handleUpdate({ update_id: id, message: { message_id: id, date: 0, text: '/admin', entities: [{ type: 'bot_command', offset: 0, length: 6 }], chat: { id, type: 'private' }, from: from(id) } });
  const press = (id, data) => bot.handleUpdate({ update_id: 100, callback_query: { id: '1', chat_instance: '1', data, from: from(id), message: { message_id: 1, date: 0, chat: { id, type: 'private' } } } });
  const { id } = await one("SELECT id FROM movies WHERE slug='sintel-2010'");
  await command(43);
  await press(43, `a:toggle:${id}`);
  assert.equal((await one('SELECT is_hidden FROM movies WHERE id=$1', [id])).is_hidden, false);
  await command(42);
  await press(42, `a:toggle:${id}`);
  Telegram.prototype.callApi = original;
  assert.equal((await one('SELECT is_hidden FROM movies WHERE id=$1', [id])).is_hidden, true);
  const texts = calls.filter(([m]) => m === 'sendMessage').map(([, p]) => p.text);
  assert.match(texts[0], /faqat adminlar/);
  assert.ok(texts.some((t) => t.includes('Boshqaruv paneli')));
});

test('Telegram orqali kirish: tasdiqlanmaguncha sessiya berilmaydi, kod bir martalik', async () => {
  const { config } = await import('../src/config.js');
  config.botUsername = 'test_bot';
  const { confirmTelegramLogin, matchNumber } = await import('../src/services/community.js');
  const server = createApp().listen(0);
  const post = async (path, body) => (await fetch(`http://127.0.0.1:${server.address().port}/api/auth/telegram/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  try {
    const { code, number } = await post('start', {});
    assert.equal(number, matchNumber(code));
    assert.equal((await post('check', { code })).user, null);
    assert.ok(await confirmTelegramLogin(code, { id: 999, first_name: 'Olim' }));
    const session = await post('check', { code });
    assert.equal(session.user.firstName, 'Olim');
    assert.ok(session.accessToken);
    assert.equal((await post('check', { code })).user, null);
    assert.equal(await confirmTelegramLogin(code, { id: 999 }), null);
  } finally {
    server.close();
  }
});

test('bot: klaviatura, til, posterli karta, sevimli, baho, buyurtma, inline, e\'lon', async () => {
  await query('UPDATE channels SET is_active=FALSE');
  await query('UPDATE movies SET is_hidden=FALSE');
  const bot = createBot('1:test');
  bot.botInfo = { id: 1, is_bot: true, username: 'test_bot', first_name: 'T' };
  const calls = [];
  const { Telegram } = await import('telegraf');
  const original = Telegram.prototype.callApi;
  Telegram.prototype.callApi = async function callApi(method, payload) {
    calls.push([method, payload]);
    return { message_id: 1 };
  };
  const from = { id: 555000, is_bot: false, first_name: '<Ali>', language_code: 'ru' };
  const chat = { id: from.id, type: 'private' };
  let n = 500;
  const say = (text) => bot.handleUpdate({ update_id: ++n, message: { message_id: n, date: 0, text, chat, from, entities: text.startsWith('/') ? [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] : undefined } });
  const press = (data) => bot.handleUpdate({ update_id: ++n, callback_query: { id: String(n), chat_instance: '1', data, from, message: { message_id: 1, date: 0, chat } } });
  const last = (method) => calls.filter(([m]) => m === method).at(-1)?.[1];
  try {
    await say('/start');
    assert.match(last('sendMessage').text, /Здравствуйте, &lt;Ali&gt;/);
    assert.ok(last('sendMessage').reply_markup.keyboard.length >= 4);

    await press('lang:uz');
    await say('🔥 Mashhur');
    assert.match(last('sendMessage').text, /Mashhur kinolar/);

    const { id } = await one("SELECT id FROM movies WHERE slug='spring-2019'");
    await press(`m:${id}`);
    assert.match(last('sendPhoto').caption, /Spring/);
    assert.ok(last('sendPhoto').reply_markup.inline_keyboard.flat().some((b) => b.callback_data === `fav:${id}`));

    await press(`fav:${id}`);
    await press(`rs:${id}:8`);
    const mine = await one('SELECT (SELECT count(*)::int FROM favorites f JOIN users u ON u.id=f.user_id WHERE u.telegram_id=555000) AS fav, (SELECT score FROM ratings r JOIN users u ON u.id=r.user_id WHERE u.telegram_id=555000) AS score');
    assert.deepEqual(mine, { fav: 1, score: 8 });
    await say('❤️ Sevimlilar');
    assert.match(last('sendMessage').text, /Sevimli/);

    await say('yoq-bunday-kino');
    const button = last('sendMessage').reply_markup.inline_keyboard[0][0];
    await press(button.callback_data);
    assert.ok(await one("SELECT 1 FROM requests WHERE title='yoq-bunday-kino'"));

    await bot.handleUpdate({ update_id: ++n, inline_query: { id: '9', from, query: 'sintel', offset: '' } });
    assert.equal(last('answerInlineQuery').results[0].title, 'Sintel (2010)');

    const { announceMovie } = await import('../src/services/broadcast.js');
    const result = await announceMovie(bot.telegram, id, 'test_bot');
    assert.ok(result.total > 0);
    assert.equal(result.sent, result.total);
  } finally {
    Telegram.prototype.callApi = original;
  }
});

test('bot admin: yuklangan kinoga janr va yosh chegarasi tugma bilan qo\'yiladi', async () => {
  const bot = createBot('1:test');
  bot.botInfo = { id: 1, is_bot: true, username: 'test_bot', first_name: 'T' };
  const { Telegram } = await import('telegraf');
  const original = Telegram.prototype.callApi;
  Telegram.prototype.callApi = async () => ({ message_id: 1 });
  const { id } = await one("SELECT id FROM movies WHERE title='Katta film'");
  const press = (who, data) => bot.handleUpdate({ update_id: 900, callback_query: { id: '1', chat_instance: '1', data, from: { id: who, is_bot: false, first_name: 'A' }, message: { message_id: 1, date: 0, chat: { id: who, type: 'private' } } } });
  try {
    await press(43, `a:age:${id}:16`);
    await press(42, `a:g:${id}:1`);
    await press(42, `a:age:${id}:12`);
  } finally {
    Telegram.prototype.callApi = original;
  }
  const row = await one('SELECT age_rating, (SELECT count(*)::int FROM movie_genres WHERE movie_id=$1) AS genres FROM movies WHERE id=$1', [id]);
  assert.deepEqual(row, { age_rating: 12, genres: 1 });
});
