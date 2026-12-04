// Barcha sozlamalar .env faylidan o'qiladi (maxfiy kalitlar kodda saqlanmaydi)
import dotenv from 'dotenv';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rootDir = path.resolve(serverDir, '..');
dotenv.config({ path: path.join(rootDir, '.env'), quiet: true });

const env = process.env;
const serverless = !!env.VERCEL; // Vercel: disk faqat vaqtinchalik, doimiy jarayon yo'q
const vercelUrl = env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '';
const isProd = env.NODE_ENV === 'production';
const isTest = env.NODE_ENV === 'test';

if (isProd && (!env.JWT_SECRET || env.JWT_SECRET.length < 32)) {
  throw new Error('Production rejimida JWT_SECRET kamida 32 belgidan iborat bo\'lishi shart');
}

export const config = {
  isProd,
  isTest,
  port: Number(env.PORT || 4000),
  databaseUrl: env.DATABASE_URL || '',
  pgliteDir: env.PGLITE_DIR || path.join(serverDir, 'data', 'pg'),
  serverless,
  databaseCa: env.DATABASE_CA || '',
  uploadDir: env.UPLOAD_DIR || (serverless ? path.join(os.tmpdir(), 'parda-uploads') : path.join(serverDir, 'uploads')),
  clientDist: path.join(rootDir, 'client', 'dist'),
  jwtSecret: env.JWT_SECRET || 'faqat-lokal-ishlab-chiqish-uchun-kalit',
  clientUrl: (env.CLIENT_URL || vercelUrl || 'http://localhost:5173').replace(/\/$/, ''),
  smtp: { host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), user: env.SMTP_USER, pass: env.SMTP_PASS, from: env.MAIL_FROM || 'Parda <no-reply@parda.uz>' },
  botToken: env.BOT_TOKEN || '',
  botUsername: (env.BOT_USERNAME || '').replace('@', ''),
  adminTelegramIds: (env.ADMIN_TELEGRAM_IDS || '').split(',').map((s) => s.trim()).filter(Boolean),
  adminEmail: env.ADMIN_EMAIL || 'admin@parda.local',
  adminPassword: env.ADMIN_PASSWORD || '',
  googleVerification: env.GOOGLE_SITE_VERIFICATION || '',
};
