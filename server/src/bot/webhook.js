// Serverless muhitda (Vercel) bot polling o'rniga webhook orqali ishlaydi
import { config } from '../config.js';
import { sha256 } from '../lib/auth.js';
import { createBot } from './index.js';

const secret = sha256(`telegram:${config.jwtSecret}`).slice(0, 48);
let bot;
const instance = () => (bot ??= createBot());

export async function telegramWebhook(req, res) {
  // faqat Telegram biladigan maxfiy sarlavha bilan kelgan so'rovlar qabul qilinadi
  if (!config.botToken || req.get('x-telegram-bot-api-secret-token') !== secret) return res.status(404).end();
  await instance().handleUpdate(req.body);
  res.status(200).end();
}

export async function registerWebhook() {
  if (!config.botToken) return;
  await instance().telegram.setWebhook(`${config.clientUrl}/api/telegram/webhook`, { secret_token: secret });
}
