// Serverless muhitda (Vercel) bot polling o'rniga webhook orqali ishlaydi
import { lookup } from 'node:dns/promises';
import { config } from '../config.js';
import { sha256 } from '../lib/auth.js';
import { safeEqual, securityLog } from '../lib/security.js';
import { createBot, setCommands } from './index.js';

const secret = sha256(`telegram:${config.jwtSecret}`).slice(0, 48);
let bot;
const instance = () => (bot ??= createBot());

export async function telegramWebhook(req, res) {
  // faqat Telegram biladigan maxfiy sarlavha bilan kelgan so'rovlar qabul qilinadi
  if (!config.botToken || !safeEqual(req.get('x-telegram-bot-api-secret-token') || '', secret)) {
    securityLog('webhook_rejected', { ip: req.ip });
    return res.status(404).end();
  }
  console.log('Telegram xabari:', Object.keys(req.body || {}).filter((k) => k !== 'update_id').join(',')); // faqat turi
  await instance().handleUpdate(req.body);
  res.status(200).end();
}

const ALLOWED = ['message', 'callback_query', 'inline_query'];

/** Telegram'dagi webhook holati logga yoziladi (maxfiy ma'lumotsiz), kerak bo'lsagina qayta o'rnatiladi */
export async function registerWebhook() {
  if (!config.botToken) return;
  const { telegram } = instance();
  const url = `${config.clientUrl}/api/telegram/webhook`;
  const info = await telegram.getWebhookInfo();
  console.log(JSON.stringify({ webhook: info.url, pending: info.pending_update_count, lastError: info.last_error_message ?? null, lastErrorAt: info.last_error_date ? new Date(info.last_error_date * 1000).toISOString() : null }));
  // manzil to'g'ri va yaqinda xato bo'lmagan bo'lsa tegmaymiz (parallel ishga tushishlarda 429 bo'lmaydi)
  const failing = info.last_error_date && Date.now() / 1000 - info.last_error_date < 3600;
  if (info.url === url && !failing) return;

  // muvaffaqiyatsiz setWebhook eski webhook'ni ham o'chirib yuboradi: ochilmaydigan domenga tegmaymiz
  const { hostname } = new URL(url);
  const address = await lookup(hostname, { family: 4 }).then((r) => r.address, () => null);
  if (!address) {
    console.error(`Webhook o'zgartirilmadi: ${hostname} hali ochilmaydi`);
    return;
  }

  const options = { secret_token: secret, allowed_updates: ALLOWED };
  for (let attempt = 1; ; attempt += 1) {
    try {
      await telegram.setWebhook(url, options);
      console.log(`Webhook o'rnatildi: ${url}`);
      await setCommands(telegram).catch((e) => console.error('setMyCommands:', e.message));
      return;
    } catch (error) {
      if (attempt === 4) throw error;
      // Telegram domen nomini aniqlay olmasa, IP manzilini o'zimiz beramiz
      if (/resolve host/i.test(error.message)) options.ip_address = address;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }
}
