// Sayt va bot birga ishlatadigan mantiq: kino buyurtmalari va Telegram orqali kirish
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Telegram } from 'telegraf';
import { config } from '../config.js';
import { query, rows, one } from '../db/index.js';
import { sha256 } from '../lib/auth.js';
import { t } from '../bot/texts.js';

/** Buyurtma holatini o'zgartiradi va muallifga bildirishnoma yuboradi */
export async function setRequestStatus(id, status) {
  const row = await one('UPDATE requests SET status=$1 WHERE id=$2 RETURNING user_id, title', [status, id]);
  if (!row) return null;
  const title = status === 'added' ? 'Buyurtma qilgan kinongiz qo\'shildi' : 'Kino buyurtmangiz rad etildi';
  await query("INSERT INTO notifications (user_id, type, title, body, link) VALUES ($1,'system',$2,$3,'/requests')", [row.user_id, title, row.title]);
  await tellRequester(row.user_id, status, row.title);
  return row;
}

// Telegram'ga bog'langan bo'lsa, javob botga ham boradi
async function tellRequester(userId, status, movieTitle) {
  if (!config.botToken || config.isTest) return;
  const to = await one('SELECT u.telegram_id::text AS id, b.lang FROM users u LEFT JOIN bot_users b ON b.telegram_id=u.telegram_id WHERE u.id=$1 AND u.telegram_id IS NOT NULL', [userId]);
  if (!to) return;
  await new Telegram(config.botToken)
    .sendMessage(to.id, t(to.lang || 'uz', status === 'added' ? 'requestAdded' : 'requestRejected', { title: movieTitle }), { parse_mode: 'HTML' })
    .catch((e) => console.error('Buyurtma javobi:', e.message));
}

/** Botdan kino buyurtmasi. 5 tadan ko'p ochiq buyurtma bo'lsa null qaytadi. */
export async function createRequest(user, title, telegram) {
  const { open } = await one("SELECT count(*)::int AS open FROM requests WHERE user_id=$1 AND status='new'", [user.id]);
  if (open >= 5) return null;
  const row = await one('INSERT INTO requests (user_id, title) VALUES ($1,$2) RETURNING id', [user.id, title]);
  const admins = await rows("SELECT telegram_id::text AS id FROM users WHERE role='admin' AND telegram_id IS NOT NULL");
  await Promise.all(admins.map((a) => telegram.sendMessage(a.id, `📝 Yangi kino buyurtmasi:\n${title}\n\n/admin → Buyurtmalar`).catch((e) => console.error('Adminga xabar:', e.message))));
  return row;
}

/** Telegram'ga bog'langan sayt hisobi; bo'lmasa yaratiladi (botda sevimli va baho uchun ham) */
export async function telegramUser(from) {
  const existing = await one('SELECT id, is_blocked FROM users WHERE telegram_id=$1', [from.id]);
  if (existing) return existing;
  // parol tasodifiy: bu hisobga faqat Telegram orqali kiriladi
  const hash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
  return one(
    `INSERT INTO users (email, password_hash, first_name, last_name, email_verified, telegram_id) VALUES ($1,$2,$3,$4,TRUE,$5)
     RETURNING id, is_blocked`,
    [`tg${from.id}@telegram.local`, hash, (from.first_name || 'Telegram').slice(0, 50), (from.last_name || '').slice(0, 50), from.id],
  );
}

/** Saytda va botda bir xil ko'rinadigan 4 xonali raqam: foydalanuvchi solishtiradi (fishingdan himoya) */
export const matchNumber = (code) => String((parseInt(sha256(code).slice(0, 6), 16) % 9000) + 1000);

export const loginPending = (code) => one('SELECT 1 FROM tg_logins WHERE code_hash=$1 AND user_id IS NULL AND expires_at > now()', [sha256(code)]);

/** Botda tasdiqlanganda: Telegram'ga bog'langan hisob topiladi yoki yangisi yaratiladi */
export async function confirmTelegramLogin(code, from) {
  if (!(await loginPending(code))) return null;
  const user = await telegramUser(from);
  if (user.is_blocked) return null;
  await query('UPDATE tg_logins SET user_id=$1 WHERE code_hash=$2 AND user_id IS NULL', [user.id, sha256(code)]);
  return user;
}
