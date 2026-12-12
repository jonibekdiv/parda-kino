// Xavfsizlik yordamchilari: jurnal (audit), TOTP ikki bosqichli kirish, sarlavhalar, Origin tekshiruvi.
// Jurnalga hech qachon parol, token yoki maxfiy kalit yozilmaydi.
import crypto from 'node:crypto';
import { config } from '../config.js';
import { query } from '../db/index.js';

// ---------- Jurnal ----------
/** Tizim jurnaliga xavfsizlik hodisasi (Vercel loglarida qidirish oson bo'lishi uchun JSON) */
export function securityLog(event, details = {}) {
  if (!config.isTest) console.warn(JSON.stringify({ security: event, ...details }));
}

/** Bazadagi audit jurnaliga yozadi. Xato bo'lsa so'rovni to'xtatmaydi. */
export async function audit(req, userId, action, target = '') {
  try {
    await query('INSERT INTO audit_log (user_id, action, target, ip) VALUES ($1,$2,$3,$4)', [userId ?? null, action.slice(0, 120), String(target).slice(0, 300), (req?.ip || '').slice(0, 64)]);
  } catch (error) {
    console.error('Audit jurnali:', error.message);
  }
}

// ---------- HTTP sarlavhalari ----------
// Bitta manba: helmet ham, vercel.json ham shu qiymatlardan foydalanadi (test ikkalasini solishtiradi)
export const CSP = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'https:'],
  'media-src': ["'self'", 'https:', 'blob:'],
  'font-src': ["'self'", 'data:'],
  'connect-src': ["'self'"],
  'frame-src': ['https://www.youtube.com', 'https://www.youtube-nocookie.com'],
  'frame-ancestors': ["'none'"],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'manifest-src': ["'self'"],
  'worker-src': ["'self'"],
};
export const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), fullscreen=(self "https://www.youtube.com" "https://www.youtube-nocookie.com")';

/** Cookie bilan ishlaydigan so'rovlar faqat o'z saytimizdan kelishi kerak (CSRF'ga qo'shimcha himoya) */
export function sameOrigin(req, res, next) {
  const origin = req.get('origin');
  if (origin) {
    let host = '';
    try { host = new URL(origin).host; } catch { /* noto'g'ri Origin */ }
    if (host !== req.get('host')) {
      securityLog('csrf_blocked', { path: req.path, origin: origin.slice(0, 100), ip: req.ip });
      return res.status(403).json({ error: 'So\'rov rad etildi', code: 'FORBIDDEN' });
    }
  }
  return next();
}

export const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// ---------- TOTP (RFC 6238): Google Authenticator va shu kabi ilovalar ----------
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32(buffer) {
  let bits = '';
  for (const byte of buffer) bits += byte.toString(2).padStart(8, '0');
  return bits.match(/.{1,5}/g).map((chunk) => ALPHABET[parseInt(chunk.padEnd(5, '0'), 2)]).join('');
}

function unbase32(text) {
  const bits = [...text.replace(/=+$/, '').toUpperCase()].map((c) => ALPHABET.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
}

function hotp(secret, counter) {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hash = crypto.createHmac('sha1', unbase32(secret)).update(message).digest();
  const offset = hash[hash.length - 1] & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1e6).padStart(6, '0');
}

export const newTotpSecret = () => base32(crypto.randomBytes(20));
export const totpNow = (secret, at = Date.now()) => hotp(secret, Math.floor(at / 30000));

/** To'g'ri bo'lsa ishlatilgan qadam raqamini qaytaradi (qayta ishlatishni taqiqlash uchun), aks holda null */
export function verifyTotp(secret, code, lastCounter = -1) {
  if (!/^\d{6}$/.test(String(code))) return null;
  const now = Math.floor(Date.now() / 30000);
  for (const counter of [now - 1, now, now + 1]) {
    if (counter > lastCounter && safeEqual(hotp(secret, counter), code)) return counter;
  }
  return null;
}

export const totpUri = (secret, email) => `otpauth://totp/${encodeURIComponent(`Parda:${email}`)}?secret=${secret}&issuer=Parda&algorithm=SHA1&digits=6&period=30`;

// ---------- Maxfiy kalitni bazada shifrlab saqlash (AES-256-GCM) ----------
const key = () => crypto.createHash('sha256').update(`mfa:${process.env.MFA_KEY || config.jwtSecret}`).digest();

export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
}

export function decrypt(payload) {
  const [iv, tag, data] = payload.split('.').map((part) => Buffer.from(part, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
