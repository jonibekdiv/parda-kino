process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = '';
process.env.SMTP_HOST = '';
process.env.ADMIN_EMAIL = 'admin@test.uz';
process.env.ADMIN_PASSWORD = 'AdminTest123';
process.env.CLIENT_URL = 'http://localhost:5173';

const { test, before, after } = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const request = (await import('supertest')).default;
const { initDb, closeDb, query } = await import('../src/db/index.js');
const { seed } = await import('../src/db/seed.js');
const { createApp } = await import('../src/app.js');

let app;
let userToken;
let adminToken;
let movie;
const as = (token) => ({ Authorization: `Bearer ${token}` });
const tokenFrom = (link) => new URL(link).searchParams.get('token');

before(async () => {
  await initDb();
  await seed();
  app = createApp();
  adminToken = (await request(app).post('/api/auth/login').send({ email: 'admin@test.uz', password: 'AdminTest123' }).expect(200)).body.accessToken;
});
after(() => closeDb());

test('register: parol hash saqlanadi, email tasdiqlanadi, takror email rad etiladi', async () => {
  const body = { email: 'Ali@Test.uz', password: 'Parol12345', firstName: 'Ali' };
  const res = await request(app).post('/api/auth/register').send(body).expect(201);
  userToken = res.body.accessToken;
  assert.equal(res.body.user.email, 'ali@test.uz');
  assert.equal(res.body.user.passwordHash, undefined);
  const { rows } = await query("SELECT password_hash FROM users WHERE email='ali@test.uz'");
  assert.ok(rows[0].password_hash.startsWith('$2'));
  await request(app).post('/api/auth/register').send(body).expect(409);
  await request(app).post('/api/auth/register').send({ ...body, email: 'x@test.uz', password: 'qisqa' }).expect(400);

  movie = (await request(app).get('/api/movies?q=sintel').expect(200)).body.items[0];
  // tasdiqlanmagan email izoh yoza olmaydi
  await request(app).post(`/api/movies/${movie.id}/comments`).set(as(userToken)).send({ body: 'Zo\'r kino' }).expect(403);
  await request(app).post('/api/auth/verify-email').send({ token: tokenFrom(res.body.devLink) }).expect(200);
  await request(app).post('/api/auth/verify-email').send({ token: tokenFrom(res.body.devLink) }).expect(400);
});

test('login, refresh va logout', async () => {
  await request(app).post('/api/auth/login').send({ email: 'ali@test.uz', password: 'xato' }).expect(401);
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: 'ali@test.uz', password: 'Parol12345' }).expect(200);
  assert.ok((await agent.post('/api/auth/refresh').expect(200)).body.accessToken);
  await agent.post('/api/auth/logout').expect(204);
  assert.equal((await agent.post('/api/auth/refresh').expect(200)).body.user, null);
  await request(app).get('/api/auth/me').set(as('soxta.token.here')).expect(401);
});

test('parolni tiklash', async () => {
  const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'yoq@test.uz' }).expect(200);
  assert.equal(unknown.body.devLink, undefined);
  const res = await request(app).post('/api/auth/forgot-password').send({ email: 'ali@test.uz' }).expect(200);
  await request(app).post('/api/auth/reset-password').send({ token: tokenFrom(res.body.devLink), password: 'YangiParol1' }).expect(200);
  await request(app).post('/api/auth/login').send({ email: 'ali@test.uz', password: 'Parol12345' }).expect(401);
  userToken = (await request(app).post('/api/auth/login').send({ email: 'ali@test.uz', password: 'YangiParol1' }).expect(200)).body.accessToken;
});

test('qidiruv, bir nechta filter, saralash va pagination', async () => {
  const all = (await request(app).get('/api/movies?limit=3&page=2').expect(200)).body;
  assert.deepEqual([all.total, all.items.length, all.pages], [7, 3, 3]);
  const filtered = (await request(app).get('/api/movies?genre=animation&language=uz&year=2010&sort=rating').expect(200)).body;
  assert.deepEqual(filtered.items.map((m) => m.title), ['Sintel']);
  // SQL injection urinishi oddiy matn sifatida qabul qilinadi
  assert.equal((await request(app).get(`/api/movies?q=${encodeURIComponent("' OR 1=1 --")}`).expect(200)).body.total, 0);
  assert.equal((await request(app).get('/api/movies?q=%25').expect(200)).body.total, 0);
  await request(app).get('/api/movies?sort=id;DROP').expect(400);
  const home = (await request(app).get('/api/movies/home').expect(200)).body;
  assert.ok(home.trending.length && home.uzbek.length && home.russian.length && home.translated.length);
  await request(app).get('/api/movies/filters').expect(200);
});

test('sevimlilar takrorlanmaydi, reyting o\'rtachasi hisoblanadi', async () => {
  await request(app).put(`/api/movies/${movie.id}/favorite`).expect(401);
  await request(app).put(`/api/movies/${movie.id}/favorite`).set(as(userToken)).expect(200);
  await request(app).put(`/api/movies/${movie.id}/favorite`).set(as(userToken)).expect(200);
  assert.equal((await request(app).get('/api/me/favorites').set(as(userToken))).body.items.length, 1);
  await request(app).put(`/api/movies/${movie.id}/rating`).set(as(userToken)).send({ score: 11 }).expect(400);
  await request(app).put(`/api/movies/${movie.id}/rating`).set(as(userToken)).send({ score: 8 }).expect(200);
  const res = await request(app).put(`/api/movies/${movie.id}/rating`).set(as(adminToken)).send({ score: 9 }).expect(200);
  assert.deepEqual([res.body.ratingAvg, res.body.ratingCount], [8.5, 2]);
  await request(app).put(`/api/movies/${movie.id}/progress`).set(as(userToken)).send({ position: 100, duration: 900 }).expect(204);
  const detail = (await request(app).get(`/api/movies/${movie.slug}`).set(as(userToken)).expect(200)).body;
  assert.deepEqual(detail.mine, { favorite: true, later: false, watched: false, rating: 8, position: 100 });
  assert.equal((await request(app).get('/api/me/continue').set(as(userToken))).body.items.length, 1);
});

test('izoh, javob, bildirishnoma, spam va shikoyat', async () => {
  const url = `/api/movies/${movie.id}/comments`;
  const first = (await request(app).post(url).set(as(userToken)).send({ body: 'Juda ta\'sirli film' }).expect(201)).body;
  await request(app).post(url).set(as(userToken)).send({ body: 'Juda ta\'sirli film' }).expect(409);
  await request(app).post(url).set(as(userToken)).send({ body: 'best casino online' }).expect(400);
  await request(app).post(url).set(as(adminToken)).send({ body: 'Fikringizga rahmat', parentId: first.id }).expect(201);
  const notes = (await request(app).get('/api/me/notifications').set(as(userToken))).body;
  const reply = notes.items.find((n) => n.type === 'reply');
  assert.ok(reply);
  await request(app).post(`/api/me/notifications/${reply.id}/read`).set(as(userToken)).expect(204);
  assert.equal((await request(app).get('/api/me/notifications').set(as(userToken))).body.unread, notes.unread - 1);
  await request(app).patch(`/api/comments/${first.id}`).set(as(adminToken)).send({ body: 'begona' }).expect(403);
  await request(app).patch(`/api/comments/${first.id}`).set(as(userToken)).send({ body: 'Tahrirlangan izoh' }).expect(200);
  await request(app).post(`/api/comments/${first.id}/report`).set(as(adminToken)).send({ reason: 'tekshiruv' }).expect(201);
  assert.equal((await request(app).get('/api/admin/reports').set(as(adminToken))).body.items.length, 1);
  await request(app).delete(`/api/comments/${first.id}`).set(as(userToken)).expect(204);
});

test('admin: huquq, kino qo\'shish, tahrirlash, yashirish, bloklash', async () => {
  await request(app).get('/api/admin/stats').expect(401);
  await request(app).get('/api/admin/stats').set(as(userToken)).expect(403);
  const stats = (await request(app).get('/api/admin/stats').set(as(adminToken)).expect(200)).body;
  assert.equal(stats.daily.length, 30);
  await request(app).post('/api/admin/movies').set(as(adminToken)).send({ title: 'X', year: 2024, posterUrl: 'javascript:alert(1)' }).expect(400);
  const created = (await request(app).post('/api/admin/movies').set(as(adminToken)).send({ title: 'Yangi Film', year: 2024, genreIds: [1], sources: [{ quality: '480p', url: 'https://example.com/a.mp4' }] }).expect(201)).body;
  assert.equal(created.slug, 'yangi-film-2024');
  assert.ok((await request(app).get('/api/me/notifications').set(as(userToken))).body.items.some((n) => n.type === 'new_movie'));
  await request(app).put(`/api/admin/movies/${created.id}`).set(as(adminToken)).send({ title: 'Yangi Film 2', year: 2024 }).expect(200);
  await request(app).patch(`/api/admin/movies/${created.id}/visibility`).set(as(adminToken)).send({ isHidden: true }).expect(200);
  await request(app).get(`/api/movies/${created.slug}`).expect(404);
  await request(app).delete(`/api/admin/movies/${created.id}`).set(as(adminToken)).expect(204);

  await request(app).post('/api/admin/upload/image').set(as(adminToken)).attach('file', Buffer.from('<script>'), { filename: 'x.png', contentType: 'image/png' }).expect(400);
  await request(app).post('/api/admin/upload/image').set(as(adminToken)).attach('file', Buffer.from('x'), { filename: 'x.exe', contentType: 'image/png' }).expect(400);

  const users = (await request(app).get('/api/admin/users?q=ali').set(as(adminToken)).expect(200)).body;
  await request(app).patch(`/api/admin/users/${users.items[0].id}`).set(as(adminToken)).send({ isBlocked: true }).expect(200);
  await request(app).get('/api/me/favorites').set(as(userToken)).expect(403);
  await request(app).patch(`/api/admin/users/${users.items[0].id}`).set(as(adminToken)).send({ isBlocked: false }).expect(200);
  await request(app).post('/api/admin/channels').set(as(adminToken)).send({ chatId: '@parda_test', title: 'Test', inviteUrl: 'https://t.me/parda_test' }).expect(201);
  await request(app).post('/api/admin/announcements').set(as(adminToken)).send({ title: 'E\'lon' }).expect(201);
});

test('SEO va hujjat', async () => {
  assert.match((await request(app).get('/robots.txt').expect(200)).text, /Sitemap/);
  assert.match((await request(app).get('/sitemap.xml').expect(200)).text, /movies\/sintel-2010/);
  const docs = (await request(app).get('/api/openapi.json').expect(200)).body;
  assert.ok(docs.paths['/auth/login'].post);
});

test('yangi fishkalar: tasodifiy, kod bilan qidirish, ro\'yxatlar, buyurtma, to\'plam', async () => {
  const random = (await request(app).get('/api/movies/random').expect(200)).body;
  assert.ok(random.slug);
  const byCode = (await request(app).get(`/api/movies?q=${movie.id}`).expect(200)).body;
  assert.ok(byCode.items.some((m) => m.id === movie.id));
  await request(app).put(`/api/movies/${movie.id}/list/later`).set(as(userToken)).expect(200);
  await request(app).put(`/api/movies/${movie.id}/list/watched`).set(as(userToken)).expect(200);
  await request(app).put(`/api/movies/${movie.id}/list/boshqa`).set(as(userToken)).expect(400);
  assert.equal((await request(app).get('/api/me/later').set(as(userToken))).body.items.length, 1);
  const detail = (await request(app).get(`/api/movies/${movie.slug}`).set(as(userToken))).body;
  assert.deepEqual([detail.mine.later, detail.mine.watched, detail.ageRating], [true, true, 12]);

  await request(app).post('/api/requests').send({ title: 'Yangi kino' }).expect(401);
  const created = (await request(app).post('/api/requests').set(as(userToken)).send({ title: 'Yangi kino' }).expect(201)).body;
  await request(app).get('/api/admin/requests').set(as(userToken)).expect(403);
  await request(app).patch(`/api/admin/requests/${created.id}`).set(as(adminToken)).send({ status: 'added' }).expect(200);
  assert.equal((await request(app).get('/api/requests/mine').set(as(userToken))).body.items[0].status, 'added');

  const collections = (await request(app).get('/api/collections').expect(200)).body.items;
  assert.equal(collections.find((c) => c.slug === 'blender').count, 7);
  assert.equal((await request(app).get('/api/collections/family').expect(200)).body.items.length, 3);
  await request(app).post('/api/admin/collections').set(as(userToken)).send({ uz: 'aa', ru: 'bb', en: 'cc' }).expect(403);
  await request(app).get('/api/movies/recent-comments').expect(200);
  assert.ok((await request(app).get('/api/movies/home').expect(200)).body.top.length);
});
