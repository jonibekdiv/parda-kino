// Kino buyurtmalari, to'plamlar va Telegram orqali kirish
import crypto from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { Telegram } from 'telegraf';
import { z } from 'zod';
import { config } from '../config.js';
import { query, rows, one } from '../db/index.js';
import { parse, idParam, HttpError } from '../lib/http.js';
import { requireAuth, requireAdmin, loginOrMfa, sha256 } from '../lib/auth.js';
import { slugify } from '../lib/slug.js';
import { CARD } from '../services/movies.js';
import { setRequestStatus, matchNumber } from '../services/community.js';

export const extra = Router();
const limiter = (limit, windowMs) => rateLimit({ windowMs, limit, skip: () => config.isTest, message: { error: 'Juda ko\'p urinish. Birozdan keyin qayta urinib ko\'ring' } });
const admin = [requireAuth, requireAdmin];

// ---------- Kino buyurtmalari ----------
const REQUEST = 'r.id, r.title, r.note, r.status, r.created_at AS "createdAt"';

async function notifyAdmins(text) {
  if (!config.botToken || config.isTest) return;
  const admins = await rows("SELECT telegram_id::text AS id FROM users WHERE role='admin' AND telegram_id IS NOT NULL");
  const telegram = new Telegram(config.botToken);
  await Promise.all(admins.map((a) => telegram.sendMessage(a.id, text).catch((e) => console.error('Adminga xabar:', e.message))));
}

extra.get('/requests/mine', requireAuth, async (req, res) => {
  res.json({ items: await rows(`SELECT ${REQUEST} FROM requests r WHERE r.user_id=$1 ORDER BY r.created_at DESC LIMIT 50`, [req.user.id]) });
});

extra.post('/requests', limiter(10, 3600000), requireAuth, async (req, res) => {
  const d = parse(z.object({ title: z.string().trim().min(2).max(150), note: z.string().trim().max(500).default('') }), req.body);
  const { open } = await one("SELECT count(*)::int AS open FROM requests WHERE user_id=$1 AND status='new'", [req.user.id]);
  if (open >= 5) throw new HttpError(429, 'Ko\'rib chiqilmagan buyurtmalaringiz 5 tadan oshmasin', 'LIMIT');
  const row = await one('INSERT INTO requests (user_id, title, note) VALUES ($1,$2,$3) RETURNING id', [req.user.id, d.title, d.note]);
  await notifyAdmins(`📝 Yangi kino buyurtmasi:\n${d.title}\n${d.note}\n\n/admin → Buyurtmalar`);
  res.status(201).json(row);
});

extra.get('/admin/requests', admin, async (req, res) => {
  res.json({ items: await rows(`SELECT ${REQUEST}, u.email AS author FROM requests r JOIN users u ON u.id=r.user_id ORDER BY (r.status='new') DESC, r.created_at DESC LIMIT 200`) });
});

extra.patch('/admin/requests/:id', admin, async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(['added', 'rejected']) }), req.body);
  if (!(await setRequestStatus(idParam(req.params.id), status))) throw new HttpError(404, 'Topilmadi', 'NOT_FOUND');
  res.json({ ok: true });
});

// ---------- To'plamlar ----------
const COLLECTION = 'c.id, c.slug, c.name_uz AS uz, c.name_ru AS ru, c.name_en AS en';

extra.get('/collections', async (req, res) => {
  res.json({ items: await rows(`SELECT ${COLLECTION}, count(m.id)::int AS count,
      COALESCE((json_agg(m.poster_url ORDER BY m.id) FILTER (WHERE m.poster_url IS NOT NULL)), '[]') AS posters,
      COALESCE((json_agg(m.id ORDER BY m.id) FILTER (WHERE m.id IS NOT NULL)), '[]') AS "movieIds"
    FROM collections c LEFT JOIN collection_movies cm ON cm.collection_id=c.id LEFT JOIN movies m ON m.id=cm.movie_id AND NOT m.is_hidden
    GROUP BY c.id ORDER BY c.id`) });
});

extra.get('/collections/:slug', async (req, res) => {
  const collection = await one(`SELECT ${COLLECTION} FROM collections c WHERE c.slug=$1`, [req.params.slug]);
  if (!collection) throw new HttpError(404, 'To\'plam topilmadi', 'NOT_FOUND');
  collection.items = await rows(`SELECT ${CARD} FROM collection_movies cm JOIN movies m ON m.id=cm.movie_id WHERE cm.collection_id=$1 AND NOT m.is_hidden ORDER BY m.year DESC`, [collection.id]);
  res.json(collection);
});

const name = z.string().trim().min(2).max(60);
extra.post('/admin/collections', admin, async (req, res) => {
  const d = parse(z.object({ uz: name, ru: name, en: name }), req.body);
  res.status(201).json(await one('INSERT INTO collections (slug, name_uz, name_ru, name_en) VALUES ($1,$2,$3,$4) RETURNING id', [slugify(d.en), d.uz, d.ru, d.en]));
});

extra.put('/admin/collections/:id/movies/:movieId', admin, async (req, res) => {
  await query('INSERT INTO collection_movies (collection_id, movie_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [idParam(req.params.id), idParam(req.params.movieId)]);
  res.json({ ok: true });
});

extra.delete('/admin/collections/:id/movies/:movieId', admin, async (req, res) => {
  await query('DELETE FROM collection_movies WHERE collection_id=$1 AND movie_id=$2', [idParam(req.params.id), idParam(req.params.movieId)]);
  res.json({ ok: true });
});

extra.delete('/admin/collections/:id', admin, async (req, res) => {
  await query('DELETE FROM collections WHERE id=$1', [idParam(req.params.id)]);
  res.status(204).end();
});

// ---------- Telegram orqali kirish ----------
// 1) sayt bir martalik kod oladi  2) foydalanuvchi botda raqamni solishtirib tasdiqlaydi  3) sayt kod bilan sessiya oladi
extra.post('/auth/telegram/start', limiter(20, 900000), async (req, res) => {
  if (!config.botUsername) throw new HttpError(503, 'Telegram bot sozlanmagan', 'NO_BOT');
  const code = crypto.randomBytes(24).toString('hex');
  await query('DELETE FROM tg_logins WHERE expires_at < now()');
  await query("INSERT INTO tg_logins (code_hash, expires_at) VALUES ($1, now() + interval '5 minutes')", [sha256(code)]);
  res.json({ code, number: matchNumber(code), url: `https://t.me/${config.botUsername}?start=login_${code}` });
});

extra.post('/auth/telegram/check', limiter(300, 900000), async (req, res) => {
  const { code } = parse(z.object({ code: z.string().regex(/^[a-f0-9]{48}$/) }), req.body);
  // tasdiqlangan yozuv bir marta ishlatiladi
  const login = await one('DELETE FROM tg_logins WHERE code_hash=$1 AND user_id IS NOT NULL AND expires_at > now() RETURNING user_id', [sha256(code)]);
  if (!login) return res.json({ user: null });
  const user = await one('SELECT * FROM users WHERE id=$1 AND NOT is_blocked', [login.user_id]);
  if (!user) throw new HttpError(403, 'Hisobingiz bloklangan', 'BLOCKED');
  // ikki bosqichli kirish yoqilgan bo'lsa, Telegram orqali kirishda ham kod so'raladi
  res.json(await loginOrMfa(res, user));
});
