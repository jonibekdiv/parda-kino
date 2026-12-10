// Sayt va bot birga ishlatadigan mantiq: kino buyurtmalari va Telegram orqali kirish
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { query, one } from '../db/index.js';
import { sha256 } from '../lib/auth.js';

/** Buyurtma holatini o'zgartiradi va muallifga bildirishnoma yuboradi */
export async function setRequestStatus(id, status) {
  const row = await one('UPDATE requests SET status=$1 WHERE id=$2 RETURNING user_id, title', [status, id]);
  if (!row) return null;
  const title = status === 'added' ? 'Buyurtma qilgan kinongiz qo\'shildi' : 'Kino buyurtmangiz rad etildi';
  await query("INSERT INTO notifications (user_id, type, title, body, link) VALUES ($1,'system',$2,$3,'/requests')", [row.user_id, title, row.title]);
  return row;
}

/** Saytda va botda bir xil ko'rinadigan 4 xonali raqam: foydalanuvchi solishtiradi (fishingdan himoya) */
export const matchNumber = (code) => String((parseInt(sha256(code).slice(0, 6), 16) % 9000) + 1000);

export const loginPending = (code) => one('SELECT 1 FROM tg_logins WHERE code_hash=$1 AND user_id IS NULL AND expires_at > now()', [sha256(code)]);

/** Botda tasdiqlanganda: Telegram'ga bog'langan hisob topiladi yoki yangisi yaratiladi */
export async function confirmTelegramLogin(code, from) {
  if (!(await loginPending(code))) return null;
  let user = await one('SELECT id, is_blocked FROM users WHERE telegram_id=$1', [from.id]);
  if (!user) {
    // parol tasodifiy: bu hisobga faqat Telegram orqali kiriladi
    const hash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    user = await one(
      `INSERT INTO users (email, password_hash, first_name, last_name, email_verified, telegram_id) VALUES ($1,$2,$3,$4,TRUE,$5)
       RETURNING id, is_blocked`,
      [`tg${from.id}@telegram.local`, hash, (from.first_name || 'Telegram').slice(0, 50), (from.last_name || '').slice(0, 50), from.id],
    );
  }
  if (user.is_blocked) return null;
  await query('UPDATE tg_logins SET user_id=$1 WHERE code_hash=$2 AND user_id IS NULL', [user.id, sha256(code)]);
  return user;
}
