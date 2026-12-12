// JWT + refresh sessiya. Access token qisqa (15 daqiqa), refresh token httpOnly cookie'da va bazada faqat hash.
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query, one } from '../db/index.js';
import { HttpError } from './http.js';
import { securityLog } from './security.js';

export const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const REFRESH_DAYS = 30;
const COOKIE = 'refresh_token';
// Vercel'da NODE_ENV sozlanmagan bo'lsa ham cookie faqat HTTPS orqali yuboriladi
const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: config.isProd || config.serverless, path: '/api/auth' };

export async function createToken(userId, type, ttlMinutes) {
  const raw = crypto.randomBytes(24).toString('hex');
  await query(
    'INSERT INTO tokens (user_id, type, token_hash, expires_at) VALUES ($1,$2,$3,$4)',
    [userId, type, sha256(raw), new Date(Date.now() + ttlMinutes * 60000)],
  );
  return raw;
}

/** Bir martalik token: topilsa o'chiriladi va user_id qaytadi */
export async function consumeToken(raw, type) {
  const row = await one('DELETE FROM tokens WHERE token_hash=$1 AND type=$2 RETURNING user_id, expires_at', [sha256(raw), type]);
  return row && new Date(row.expires_at) > new Date() ? row.user_id : null;
}

export const publicUser = (u) => ({
  id: u.id, email: u.email, firstName: u.first_name, lastName: u.last_name, bio: u.bio, avatarUrl: u.avatar_url,
  role: u.role, emailVerified: u.email_verified, telegramLinked: u.telegram_id != null, mfaEnabled: !!u.mfa_enabled, createdAt: u.created_at,
});

/** Ikki bosqichli kirish yoqilgan bo'lsa sessiya o'rniga 5 daqiqalik oraliq token beriladi */
export async function loginOrMfa(res, user) {
  if (!user.mfa_enabled) return startSession(res, user);
  await query("DELETE FROM tokens WHERE user_id=$1 AND type='mfa'", [user.id]);
  return { mfaRequired: true, mfaToken: await createToken(user.id, 'mfa', 5) };
}

export const signAccess = (user) => jwt.sign({ sub: String(user.id) }, config.jwtSecret, { expiresIn: '15m', algorithm: 'HS256' });

export async function startSession(res, user) {
  const refresh = await createToken(user.id, 'refresh', REFRESH_DAYS * 24 * 60);
  res.cookie(COOKIE, refresh, { ...cookieOptions, maxAge: REFRESH_DAYS * 86400000 });
  return { accessToken: signAccess(user), user: publicUser(user) };
}

export async function endSession(req, res) {
  const raw = req.cookies?.[COOKIE];
  if (raw) await query('DELETE FROM tokens WHERE token_hash=$1', [sha256(raw)]);
  res.clearCookie(COOKIE, cookieOptions);
}

export const refreshCookie = (req) => req.cookies?.[COOKIE];

async function userFromRequest(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  try {
    const { sub } = jwt.verify(header.slice(7), config.jwtSecret, { algorithms: ['HS256'] });
    // har so'rovda bazadan o'qiladi: bloklash va rol o'zgarishi darhol kuchga kiradi
    return await one('SELECT * FROM users WHERE id=$1', [Number(sub)]);
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') return null;
    throw err;
  }
}

export async function optionalAuth(req, res, next) {
  const user = await userFromRequest(req);
  req.user = user && !user.is_blocked ? user : null;
  next();
}

export async function requireAuth(req, res, next) {
  const user = await userFromRequest(req);
  if (!user) throw new HttpError(401, 'Tizimga kiring', 'UNAUTHORIZED');
  if (user.is_blocked) throw new HttpError(403, 'Hisobingiz bloklangan', 'BLOCKED');
  req.user = user;
  query('UPDATE users SET last_active_at=now() WHERE id=$1', [user.id]).catch((e) => console.error(e));
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    securityLog('admin_denied', { userId: req.user?.id ?? null, path: req.originalUrl.split('?')[0], ip: req.ip });
    throw new HttpError(403, 'Faqat administrator uchun', 'FORBIDDEN');
  }
  next();
}

export function requireVerified(req, res, next) {
  if (!req.user.email_verified) throw new HttpError(403, 'Avval email manzilingizni tasdiqlang', 'EMAIL_NOT_VERIFIED');
  next();
}
