// Xavfsizlik testlari: ruxsatlar, IDOR, kiritma tekshiruvi, sarlavhalar, qulf, ikki bosqichli kirish, jurnal
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = '';
process.env.SMTP_HOST = '';
process.env.ADMIN_EMAIL = 'admin@sec.uz';
process.env.ADMIN_PASSWORD = 'AdminTest123';
process.env.CLIENT_URL = 'http://localhost:5173';

const { test, before, after } = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const fs = await import('node:fs');
const request = (await import('supertest')).default;
const { initDb, closeDb, query } = await import('../src/db/index.js');
const { seed } = await import('../src/db/seed.js');
const { createApp } = await import('../src/app.js');
const { totpNow } = await import('../src/lib/security.js');

let app;
let admin;
let alice;
let bob;
let movie;
const as = (token) => ({ Authorization: `Bearer ${token}` });
const register = async (email) => (await request(app).post('/api/auth/register').send({ email, password: 'Parol12345', firstName: 'Test' }).expect(201)).body.accessToken;

before(async () => {
  await initDb();
  await seed();
  app = createApp();
  admin = (await request(app).post('/api/auth/login').send({ email: 'admin@sec.uz', password: 'AdminTest123' }).expect(200)).body.accessToken;
  alice = await register('alice@sec.uz');
  bob = await register('bob@sec.uz');
  movie = (await request(app).get('/api/movies?q=sintel').expect(200)).body.items[0];
});
after(() => closeDb());

test('xavfsizlik sarlavhalari bor va vercel.json bilan bir xil', async () => {
  const res = await request(app).get('/api/health').expect(200);
  assert.equal(res.headers['x-frame-options'], 'DENY');
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.match(res.headers['strict-transport-security'], /max-age=63072000/);
  assert.match(res.headers['permissions-policy'], /camera=\(\)/);
  assert.equal(res.headers['x-powered-by'], undefined);
  const directives = (value) => value.split(';').map((d) => d.trim()).filter((d) => d && d !== 'upgrade-insecure-requests').sort();
  const csp = res.headers['content-security-policy'];
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /script-src 'self'(;|$)/);
  const vercel = JSON.parse(fs.readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  const headers = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));
  assert.deepEqual(directives(headers['Content-Security-Policy']), directives(csp));
  assert.equal(headers['Permissions-Policy'], res.headers['permissions-policy']);
});

test('admin API: mehmon 401, oddiy foydalanuvchi 403', async () => {
  for (const url of ['/api/admin/stats', '/api/admin/users', '/api/admin/audit', '/api/admin/requests']) {
    await request(app).get(url).expect(401);
    await request(app).get(url).set(as(alice)).expect(403);
  }
  await request(app).post('/api/admin/movies').set(as(alice)).send({ title: 'x', year: 2000 }).expect(403);
  // o'ziga admin rolini bera olmaydi: profil faqat ism va bio'ni o'zgartiradi
  const me = (await request(app).patch('/api/me').set(as(alice)).send({ firstName: 'A', lastName: '', role: 'admin' }).expect(200)).body.user;
  assert.equal(me.role, 'user');
  await request(app).get('/api/admin/stats').set(as(alice)).expect(403);
  await request(app).get('/api/auth/me').set(as('eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.')).expect(401);
});

test('IDOR: boshqaning izohini o\'zgartirib bo\'lmaydi, bildirishnomasi tegmaydi', async () => {
  const comment = (await request(app).post(`/api/movies/${movie.id}/comments`).set(as(admin)).send({ body: 'Admin izohi' }).expect(201)).body;
  await request(app).patch(`/api/comments/${comment.id}`).set(as(bob)).send({ body: 'Buzilgan izoh' }).expect(403);
  await request(app).delete(`/api/comments/${comment.id}`).set(as(bob)).expect(403);
  const { rows } = await query("SELECT n.id FROM notifications n JOIN users u ON u.id=n.user_id WHERE u.email='alice@sec.uz' LIMIT 1");
  await request(app).post(`/api/me/notifications/${rows[0].id}/read`).set(as(bob)).expect(204);
  const after = await query('SELECT is_read FROM notifications WHERE id=$1', [rows[0].id]);
  assert.equal(after.rows[0].is_read, false);
});

test('noto\'g\'ri kiritma rad etiladi, SQL injection ishlamaydi, xato tafsiloti chiqmaydi', async () => {
  const injected = await request(app).get('/api/movies').query({ q: "' OR 1=1 --" }).expect(200);
  assert.equal(injected.body.items.length, 0);
  await request(app).get('/api/movies').query({ sort: 'id; DROP TABLE users' }).expect(400);
  await request(app).post('/api/movies/abc/view').expect(400);
  await request(app).put(`/api/movies/${movie.id}/rating`).set(as(admin)).send({ score: 11 }).expect(400);
  await request(app).post('/api/auth/register').send({ email: 'yomon', password: 'Parol12345', firstName: 'x' }).expect(400);
  await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send(JSON.stringify({ email: 'a@b.uz', password: 'x'.repeat(300000) })).expect(413);
  const missing = await request(app).get('/api/yoq-manzil').expect(404);
  assert.equal(missing.body.stack, undefined);
  await request(app).post('/api/admin/movies').set(as(admin)).send({ title: 'X', year: 2000, posterUrl: 'javascript:alert(1)' }).expect(400);
});

test('fayl yuklash: soxta rasm va SVG qabul qilinmaydi', async () => {
  await request(app).post('/api/me/avatar').set(as(alice)).attach('file', Buffer.from('<?php echo 1; ?>'), { filename: 'a.png', contentType: 'image/png' }).expect(400);
  await request(app).post('/api/me/avatar').set(as(alice)).attach('file', Buffer.from('<svg onload="alert(1)"/>'), { filename: 'a.svg', contentType: 'image/svg+xml' }).expect(400);
  await request(app).post('/api/me/avatar').set(as(alice)).attach('file', Buffer.from('xx'), { filename: '../../evil.png', contentType: 'image/png' }).expect(400);
});

test('sessiya: boshqa saytdan refresh/logout rad etiladi, javobda maxfiy maydonlar yo\'q', async () => {
  const agent = request.agent(app);
  const login = await agent.post('/api/auth/login').send({ email: 'alice@sec.uz', password: 'Parol12345' }).expect(200);
  const cookie = login.headers['set-cookie'][0];
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Path=\/api\/auth/);
  await agent.post('/api/auth/refresh').set('Origin', 'https://evil.example').expect(403);
  await agent.post('/api/auth/logout').set('Origin', 'https://evil.example').expect(403);
  assert.ok((await agent.post('/api/auth/refresh').expect(200)).body.accessToken);
  const me = (await request(app).get('/api/auth/me').set(as(alice)).expect(200)).body.user;
  for (const key of ['password_hash', 'passwordHash', 'mfa_secret', 'mfaSecret']) assert.equal(me[key], undefined);
  const user = (await request(app).get('/api/admin/users?q=alice').set(as(admin)).expect(200)).body.items[0];
  assert.equal(user.password_hash, undefined);
});

test('hisob qulfi: 10 ta xato urinishdan keyin to\'g\'ri parol ham vaqtincha ishlamaydi', async () => {
  await register('lock@sec.uz');
  for (let i = 0; i < 10; i += 1) await request(app).post('/api/auth/login').send({ email: 'lock@sec.uz', password: 'Xato12345' }).expect(401);
  await request(app).post('/api/auth/login').send({ email: 'lock@sec.uz', password: 'Parol12345' }).expect(429);
  const { rows } = await query("SELECT target FROM audit_log a JOIN users u ON u.id=a.user_id WHERE u.email='lock@sec.uz' AND action='login_failed'");
  assert.equal(rows.length, 10);
  assert.ok(rows.every((r) => !r.target.includes('Xato12345')));
});

test('ikki bosqichli kirish (TOTP): yoqish, kod bilan kirish, kodni qayta ishlatib bo\'lmaydi', async () => {
  const token = await register('mfa@sec.uz');
  const { secret, uri } = (await request(app).post('/api/auth/mfa/setup').set(as(token)).expect(200)).body;
  assert.match(uri, /^otpauth:\/\/totp\//);
  const stored = await query("SELECT mfa_secret FROM users WHERE email='mfa@sec.uz'");
  assert.notEqual(stored.rows[0].mfa_secret, secret); // bazada shifrlangan
  await request(app).post('/api/auth/mfa/enable').set(as(token)).send({ code: '000000' }).expect(400);
  await request(app).post('/api/auth/mfa/enable').set(as(token)).send({ code: totpNow(secret) }).expect(200);

  const step = (await request(app).post('/api/auth/login').send({ email: 'mfa@sec.uz', password: 'Parol12345' }).expect(200)).body;
  assert.equal(step.mfaRequired, true);
  assert.equal(step.accessToken, undefined);
  await request(app).post('/api/auth/mfa/verify').send({ mfaToken: step.mfaToken, code: '123456' }).expect(400);
  const next = totpNow(secret, Date.now() + 30000);
  assert.ok((await request(app).post('/api/auth/mfa/verify').send({ mfaToken: step.mfaToken, code: next }).expect(200)).body.accessToken);
  // bir martalik: oraliq token ham, kod ham qayta ishlamaydi
  await request(app).post('/api/auth/mfa/verify').send({ mfaToken: step.mfaToken, code: next }).expect(400);
  const again = (await request(app).post('/api/auth/login').send({ email: 'mfa@sec.uz', password: 'Parol12345' }).expect(200)).body;
  await request(app).post('/api/auth/mfa/verify').send({ mfaToken: again.mfaToken, code: next }).expect(400);
});

test('admin harakatlari jurnalga yoziladi', async () => {
  const bobId = (await request(app).get('/api/admin/users?q=bob').set(as(admin)).expect(200)).body.items[0].id;
  await request(app).patch(`/api/admin/users/${bobId}`).set(as(admin)).send({ isBlocked: true }).expect(200);
  await request(app).get('/api/me/favorites').set(as(bob)).expect(403);
  const log = (await request(app).get('/api/admin/audit').set(as(admin)).expect(200)).body.items;
  const entry = log.find((e) => e.action === `PATCH /api/admin/users/${bobId}`);
  assert.ok(entry);
  assert.equal(entry.email, 'admin@sec.uz');
  assert.equal(entry.target, '{"isBlocked":true}');
  // admin o'zini bloklay yoki rolini tushira olmaydi
  const adminId = (await request(app).get('/api/auth/me').set(as(admin)).expect(200)).body.user.id;
  await request(app).patch(`/api/admin/users/${adminId}`).set(as(admin)).send({ role: 'user' }).expect(400);
});
