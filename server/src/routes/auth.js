import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { query, one } from '../db/index.js';
import { parse, HttpError } from '../lib/http.js';
import { createToken, consumeToken, startSession, endSession, refreshCookie, requireAuth, publicUser, loginOrMfa, sha256 } from '../lib/auth.js';
import { audit, securityLog, sameOrigin, newTotpSecret, verifyTotp, totpUri, encrypt, decrypt } from '../lib/security.js';
import { sendLink } from '../lib/mailer.js';

export const auth = Router();

const limiter = rateLimit({ windowMs: 15 * 60000, limit: 30, standardHeaders: true, legacyHeaders: false, skip: () => config.isTest, message: { error: 'Juda ko\'p urinish. Birozdan keyin qayta urinib ko\'ring' } });

const email = z.string().trim().toLowerCase().email().max(200);
export const password = z.string().min(8, 'Parol kamida 8 belgi').max(72)
  .regex(/[A-Za-z]/, 'Parolda harf bo\'lsin').regex(/\d/, 'Parolda raqam bo\'lsin');

const verifyLink = async (user) => sendLink(user.email, 'Parda: emailni tasdiqlang', 'Emailingizni tasdiqlash uchun havolani oching:', `${config.clientUrl}/verify-email?token=${await createToken(user.id, 'verify', 24 * 60)}`);

auth.post('/register', limiter, async (req, res) => {
  const data = parse(z.object({ email, password, firstName: z.string().trim().min(1).max(50), lastName: z.string().trim().max(50).default('') }), req.body);
  if (await one('SELECT 1 FROM users WHERE email=$1', [data.email])) throw new HttpError(409, 'Bu email allaqachon ro\'yxatdan o\'tgan', 'EMAIL_TAKEN');
  const user = await one(
    'INSERT INTO users (email, password_hash, first_name, last_name) VALUES ($1,$2,$3,$4) RETURNING *',
    [data.email, await bcrypt.hash(data.password, 12), data.firstName, data.lastName],
  );
  await query("INSERT INTO notifications (user_id, type, title, body) VALUES ($1,'system','Parda platformasiga xush kelibsiz','Emailingizni tasdiqlang va kinolarga baho bering.')", [user.id]);
  const mail = await verifyLink(user);
  res.status(201).json({ ...(await startSession(res, user)), ...mail });
});

// mavjud bo'lmagan email uchun ham bcrypt ishlaydi - javob vaqti orqali email aniqlab bo'lmaydi
const dummyHash = bcrypt.hashSync('dummy-password-1', 12);

// Hisob bo'yicha qulf: rate limit IP bo'yicha, bu esa turli IP'lardan parol terishni to'xtatadi
const LOCK_LIMIT = 10;
const LOCK_MINUTES = 15;
const tooMany = () => new HttpError(429, 'Juda ko\'p urinish. Birozdan keyin qayta urinib ko\'ring', 'LOCKED');

async function recentFailures(userId, action) {
  const { count } = await one(`SELECT count(*)::int AS count FROM audit_log WHERE user_id=$1 AND action=$2 AND created_at > now() - interval '${LOCK_MINUTES} minutes'`, [userId, action]);
  return count;
}

auth.post('/login', limiter, async (req, res) => {
  const data = parse(z.object({ email, password: z.string().min(1).max(72) }), req.body);
  const user = await one('SELECT * FROM users WHERE email=$1', [data.email]);
  if (user && (await recentFailures(user.id, 'login_failed')) >= LOCK_LIMIT) {
    securityLog('account_locked', { userId: user.id, ip: req.ip });
    throw tooMany();
  }
  const ok = await bcrypt.compare(data.password, user?.password_hash || dummyHash);
  if (!user || !ok) {
    securityLog('login_failed', { userId: user?.id ?? null, ip: req.ip });
    if (user) await audit(req, user.id, 'login_failed');
    throw new HttpError(401, 'Email yoki parol noto\'g\'ri', 'BAD_CREDENTIALS');
  }
  if (user.is_blocked) throw new HttpError(403, 'Hisobingiz bloklangan', 'BLOCKED');
  if (user.role === 'admin' && !user.mfa_enabled) await audit(req, user.id, 'admin_login');
  res.json(await loginOrMfa(res, user));
});

// ---------- Ikki bosqichli kirish (TOTP) ----------
const code = z.string().trim().regex(/^\d{6}$/, '6 xonali kod kiriting');

auth.post('/mfa/verify', limiter, async (req, res) => {
  const data = parse(z.object({ mfaToken: z.string().min(10).max(100), code }), req.body);
  const row = await one("SELECT user_id FROM tokens WHERE token_hash=$1 AND type='mfa' AND expires_at > now()", [sha256(data.mfaToken)]);
  const user = row && (await one('SELECT * FROM users WHERE id=$1 AND NOT is_blocked', [row.user_id]));
  if (!user?.mfa_enabled) throw new HttpError(400, 'Kirish muddati o\'tdi. Qaytadan kiring', 'BAD_TOKEN');
  if ((await recentFailures(user.id, 'mfa_failed')) >= 5) {
    await query("DELETE FROM tokens WHERE user_id=$1 AND type='mfa'", [user.id]);
    securityLog('mfa_locked', { userId: user.id, ip: req.ip });
    throw tooMany();
  }
  const counter = verifyTotp(decrypt(user.mfa_secret), data.code, Number(user.mfa_counter));
  if (counter === null) {
    await audit(req, user.id, 'mfa_failed');
    securityLog('mfa_failed', { userId: user.id, ip: req.ip });
    throw new HttpError(400, 'Kod noto\'g\'ri', 'BAD_CODE');
  }
  // bir kod ikki marta ishlatilmaydi
  await query('UPDATE users SET mfa_counter=$1 WHERE id=$2', [counter, user.id]);
  await query("DELETE FROM tokens WHERE user_id=$1 AND type='mfa'", [user.id]);
  await audit(req, user.id, user.role === 'admin' ? 'admin_login' : 'login_mfa');
  res.json(await startSession(res, user));
});

auth.post('/mfa/setup', limiter, requireAuth, async (req, res) => {
  if (req.user.mfa_enabled) throw new HttpError(400, 'Ikki bosqichli kirish allaqachon yoqilgan', 'MFA_ON');
  const secret = newTotpSecret();
  await query('UPDATE users SET mfa_secret=$1 WHERE id=$2', [encrypt(secret), req.user.id]);
  res.json({ secret, uri: totpUri(secret, req.user.email) });
});

auth.post('/mfa/enable', limiter, requireAuth, async (req, res) => {
  const data = parse(z.object({ code }), req.body);
  if (req.user.mfa_enabled || !req.user.mfa_secret) throw new HttpError(400, 'Avval kalit oling', 'MFA_SETUP');
  const counter = verifyTotp(decrypt(req.user.mfa_secret), data.code);
  if (counter === null) throw new HttpError(400, 'Kod noto\'g\'ri', 'BAD_CODE');
  await query('UPDATE users SET mfa_enabled=TRUE, mfa_counter=$1 WHERE id=$2', [counter, req.user.id]);
  await audit(req, req.user.id, 'mfa_enabled');
  res.json({ user: publicUser({ ...req.user, mfa_enabled: true }) });
});

auth.post('/mfa/disable', limiter, requireAuth, async (req, res) => {
  const data = parse(z.object({ password: z.string().min(1).max(72), code }), req.body);
  if (!req.user.mfa_enabled) return res.json({ user: publicUser(req.user) });
  const okPassword = await bcrypt.compare(data.password, req.user.password_hash);
  const counter = verifyTotp(decrypt(req.user.mfa_secret), data.code, Number(req.user.mfa_counter));
  if (!okPassword || counter === null) {
    await audit(req, req.user.id, 'mfa_failed');
    throw new HttpError(400, 'Parol yoki kod noto\'g\'ri', 'BAD_CODE');
  }
  await query('UPDATE users SET mfa_enabled=FALSE, mfa_secret=NULL, mfa_counter=-1 WHERE id=$1', [req.user.id]);
  await audit(req, req.user.id, 'mfa_disabled');
  res.json({ user: publicUser({ ...req.user, mfa_enabled: false }) });
});

auth.post('/refresh', sameOrigin, async (req, res) => {
  const raw = refreshCookie(req);
  if (!raw) return res.json({ user: null });
  // token aylantiriladi: eskisi o'chadi, yangisi beriladi
  const userId = await consumeToken(raw, 'refresh');
  const user = userId && (await one('SELECT * FROM users WHERE id=$1 AND NOT is_blocked', [userId]));
  if (!user) {
    await endSession(req, res);
    return res.json({ user: null });
  }
  res.json(await startSession(res, user));
});

auth.post('/logout', sameOrigin, async (req, res) => {
  await endSession(req, res);
  res.status(204).end();
});

auth.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

auth.post('/verify-email', limiter, async (req, res) => {
  const { token } = parse(z.object({ token: z.string().min(10).max(100) }), req.body);
  const userId = await consumeToken(token, 'verify');
  if (!userId) throw new HttpError(400, 'Havola eskirgan yoki noto\'g\'ri', 'BAD_TOKEN');
  await query('UPDATE users SET email_verified=TRUE WHERE id=$1', [userId]);
  res.json({ ok: true });
});

auth.post('/resend-verification', limiter, requireAuth, async (req, res) => {
  if (req.user.email_verified) return res.json({ ok: true });
  res.json({ ok: true, ...(await verifyLink(req.user)) });
});

auth.post('/forgot-password', limiter, async (req, res) => {
  const data = parse(z.object({ email }), req.body);
  const user = await one('SELECT * FROM users WHERE email=$1', [data.email]);
  let mail = {};
  if (user) {
    const token = await createToken(user.id, 'reset', 60);
    mail = await sendLink(user.email, 'Parda: parolni tiklash', 'Yangi parol o\'rnatish uchun havolani oching (1 soat amal qiladi):', `${config.clientUrl}/reset-password?token=${token}`);
  }
  // email bor-yo'qligi oshkor qilinmaydi
  res.json({ ok: true, ...mail });
});

auth.post('/reset-password', limiter, async (req, res) => {
  const data = parse(z.object({ token: z.string().min(10).max(100), password }), req.body);
  const userId = await consumeToken(data.token, 'reset');
  if (!userId) throw new HttpError(400, 'Havola eskirgan yoki noto\'g\'ri', 'BAD_TOKEN');
  await query('UPDATE users SET password_hash=$1, email_verified=TRUE WHERE id=$2', [await bcrypt.hash(data.password, 12), userId]);
  await query("DELETE FROM tokens WHERE user_id=$1 AND type IN ('refresh','reset')", [userId]);
  await audit(req, userId, 'password_reset');
  res.json({ ok: true });
});

auth.post('/change-password', limiter, requireAuth, async (req, res) => {
  const data = parse(z.object({ currentPassword: z.string().max(72), newPassword: password }), req.body);
  if (!(await bcrypt.compare(data.currentPassword, req.user.password_hash))) throw new HttpError(400, 'Joriy parol noto\'g\'ri', 'BAD_PASSWORD');
  await query('UPDATE users SET password_hash=$1 WHERE id=$2', [await bcrypt.hash(data.newPassword, 12), req.user.id]);
  await query("DELETE FROM tokens WHERE user_id=$1 AND type='refresh'", [req.user.id]);
  await audit(req, req.user.id, 'password_changed');
  res.json(await startSession(res, req.user));
});
