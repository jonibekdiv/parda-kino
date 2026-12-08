// Telegram fayl ombori sifatida. Bot API faylni qaytarib berishda 20 MB bilan cheklangan.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { query } from '../db/index.js';

export const MAX_STREAM_BYTES = 20 * 1024 * 1024;
const cache = new Map();

/** Faylning Telegram'dagi vaqtinchalik yo'li (taxminan 1 soat amal qiladi). Katta yoki topilmagan fayl uchun null. */
export async function telegramFile(fileId) {
  const cached = cache.get(fileId);
  if (cached && cached.expires > Date.now()) return cached;
  const response = await fetch(`https://api.telegram.org/bot${config.botToken}/getFile?file_id=${encodeURIComponent(fileId)}`);
  const body = await response.json();
  if (!body.ok || !body.result.file_path) return null;
  // bu manzilda bot tokeni bor: u hech qachon foydalanuvchiga yuborilmaydi va logga yozilmaydi
  const file = { url: `https://api.telegram.org/file/bot${config.botToken}/${body.result.file_path}`, path: body.result.file_path, size: body.result.file_size, expires: Date.now() + 50 * 60000 };
  cache.set(fileId, file);
  return file;
}

/** Video kadrini (thumbnail) poster qilib saqlaydi */
export async function savePoster(fileId) {
  const file = await telegramFile(fileId);
  if (!file) return null;
  const data = Buffer.from(await (await fetch(file.url)).arrayBuffer());
  const name = `${crypto.randomUUID()}.jpg`;
  if (config.serverless) {
    await query('INSERT INTO files (name, mime, data) VALUES ($1,$2,$3)', [name, 'image/jpeg', data]);
  } else {
    fs.mkdirSync(config.uploadDir, { recursive: true });
    fs.writeFileSync(path.join(config.uploadDir, name), data);
  }
  return `/uploads/${name}`;
}
