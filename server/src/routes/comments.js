import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../db/index.js';
import { parse, idParam, HttpError } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';

export const commentBody = z.string().trim().min(2, 'Izoh juda qisqa').max(1000, 'Izoh 1000 belgidan oshmasin');

const BANNED = [/\bcasino\b/i, /\bkazino\b/i, /1xbet/i, /\bporn/i, /\bblyat/i, /\bsuka\b/i, /\bfuck/i];

/** Spam va nomaqbul izohlarni cheklash */
export async function checkSpam(userId, body, ignoreId = 0) {
  if (BANNED.some((re) => re.test(body))) throw new HttpError(400, 'Izohda taqiqlangan so\'z bor', 'SPAM');
  if ((body.match(/https?:\/\/|t\.me\//gi) || []).length > 1) throw new HttpError(400, 'Izohda havolalar juda ko\'p', 'SPAM');
  if (/(.)\1{14,}/u.test(body)) throw new HttpError(400, 'Bir xil belgi juda ko\'p takrorlangan', 'SPAM');
  const duplicate = await one("SELECT 1 FROM comments WHERE user_id=$1 AND body=$2 AND id<>$3 AND created_at > now() - interval '1 day'", [userId, body, ignoreId]);
  if (duplicate) throw new HttpError(409, 'Bu izohni allaqachon yozgansiz', 'DUPLICATE');
}

export const comments = Router();
comments.use(requireAuth);

async function own(req, allowAdmin) {
  const comment = await one('SELECT * FROM comments WHERE id=$1', [idParam(req.params.id)]);
  if (!comment) throw new HttpError(404, 'Izoh topilmadi', 'NOT_FOUND');
  if (comment.user_id !== req.user.id && !(allowAdmin && req.user.role === 'admin')) throw new HttpError(403, 'Bu izoh sizniki emas', 'FORBIDDEN');
  return comment;
}

comments.patch('/:id', async (req, res) => {
  const comment = await own(req, false);
  const { body } = parse(z.object({ body: commentBody }), req.body);
  await checkSpam(req.user.id, body, comment.id);
  await query('UPDATE comments SET body=$1, updated_at=now() WHERE id=$2', [body, comment.id]);
  res.json({ ok: true });
});

comments.delete('/:id', async (req, res) => {
  const comment = await own(req, true);
  await query('DELETE FROM comments WHERE id=$1', [comment.id]);
  res.status(204).end();
});

comments.post('/:id/report', async (req, res) => {
  const id = idParam(req.params.id);
  const { reason } = parse(z.object({ reason: z.string().trim().min(3).max(300) }), req.body);
  const comment = await one('SELECT user_id FROM comments WHERE id=$1', [id]);
  if (!comment) throw new HttpError(404, 'Izoh topilmadi', 'NOT_FOUND');
  if (comment.user_id === req.user.id) throw new HttpError(400, 'O\'z izohingizga shikoyat qila olmaysiz');
  await query('INSERT INTO reports (comment_id, user_id, reason) VALUES ($1,$2,$3) ON CONFLICT (comment_id, user_id) DO NOTHING', [id, req.user.id, reason]);
  // 5 ta shikoyat yig'ilsa izoh moderator ko'rguncha yashiriladi
  await query('UPDATE comments SET is_hidden=TRUE WHERE id=$1 AND (SELECT count(*) FROM reports WHERE comment_id=$1 AND status=\'open\') >= 5', [id]);
  res.status(201).json({ ok: true });
});
