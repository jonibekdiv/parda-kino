// Serverless muhitda (Vercel) bot polling o'rniga webhook orqali ishlaydi
import { config } from '../config.js';
import { sha256 } from '../lib/auth.js';
import { safeEqual } from '../lib/security.js';
import { createBot, setCommands } from './index.js';

const secret = sha256(`telegram:${config.jwtSecret}`).slice(0, 48);
let bot;
const instance = () => (bot ??= createBot());

export async function telegramWebhook(req, res) {
  // faqat Telegram biladigan maxfiy sarlavha bilan kelgan so'rovlar qabul qilinadi
  if (!config.botToken || !safeEqual(req.get('x-telegram-bot-api-secret-token') || '', secret)) return res.status(404).end();
  await instance().handleUpdate(req.body);
  res.status(200).end();
}

export async function registerWebhook() {
  if (!config.botToken) return;
  // bir nechta funksiya nusxasi bir vaqtda ishga tushsa Telegram 429 qaytarishi mumkin: kutib qayta urinamiz
  for (let attempt = 1; ; attempt += 1) {
    try {
      await instance().telegram.setWebhook(`${config.clientUrl}/api/telegram/webhook`, { secret_token: secret, allowed_updates: ['message', 'callback_query', 'inline_query'] });
      console.log('Webhook o\'rnatildi');
      await setCommands(instance().telegram).catch((e) => console.error('setMyCommands:', e.message));
      return;
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }
}
