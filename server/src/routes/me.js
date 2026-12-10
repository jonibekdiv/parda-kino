// Shaxsiy kabinet
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { query, rows, one } from '../db/index.js';
import { parse, idParam } from '../lib/http.js';
import { requireAuth, publicUser, createToken } from '../lib/auth.js';
import { upload } from '../lib/upload.js';
import { CARD } from '../services/movies.js';

export const me = Router();
me.use(requireAuth);

me.patch('/', async (req, res) => {
  const d = parse(z.object({ firstName: z.string().trim().min(1).max(50), lastName: z.string().trim().max(50), bio: z.string().trim().max(500).default('') }), req.body);
  const user = await one('UPDATE users SET first_name=$1, last_name=$2, bio=$3 WHERE id=$4 RETURNING *', [d.firstName, d.lastName, d.bio, req.user.id]);
  res.json({ user: publicUser(user) });
});

me.post('/avatar', upload('image'), async (req, res) => {
  const user = await one('UPDATE users SET avatar_url=$1 WHERE id=$2 RETURNING *', [req.fileUrl, req.user.id]);
  res.json({ user: publicUser(user) });
});

const movieList = (join, order, extra = '', where = '') => async (req, res) => {
  res.json({ items: await rows(`SELECT ${CARD}${extra} FROM ${join} JOIN movies m ON m.id = x.movie_id WHERE x.user_id=$1 AND NOT m.is_hidden ${where} ORDER BY ${order} LIMIT 100`, [req.user.id]) });
};
const PROGRESS = ', x.position_sec AS "position", x.duration_sec AS "duration", x.updated_at AS "at"';

me.get('/favorites', movieList('favorites x', 'x.created_at DESC'));
me.get('/later', movieList('user_lists x', 'x.created_at DESC', '', "AND x.list='later'"));
me.get('/watched', movieList('user_lists x', 'x.created_at DESC', '', "AND x.list='watched'"));
me.get('/history', movieList('watch_progress x', 'x.updated_at DESC', PROGRESS));
me.get('/continue', movieList('watch_progress x', 'x.updated_at DESC', PROGRESS, 'AND x.position_sec > 5 AND x.position_sec < x.duration_sec * 0.95'));
me.get('/ratings', movieList('ratings x', 'x.updated_at DESC', ', x.score, x.updated_at AS "at"'));
me.get('/downloads', movieList('downloads x', 'x.created_at DESC', ', x.created_at AS "at"'));

me.delete('/history', async (req, res) => {
  await query('DELETE FROM watch_progress WHERE user_id=$1', [req.user.id]);
  res.status(204).end();
});

me.get('/comments', async (req, res) => {
  res.json({ items: await rows('SELECT c.id, c.body, c.created_at AS "createdAt", c.is_hidden AS "isHidden", m.title, m.slug FROM comments c JOIN movies m ON m.id=c.movie_id WHERE c.user_id=$1 ORDER BY c.created_at DESC LIMIT 100', [req.user.id]) });
});

me.get('/notifications', async (req, res) => {
  const items = await rows('SELECT id, type, title, body, link, is_read AS "isRead", created_at AS "createdAt" FROM notifications WHERE user_id=$1 ORDER BY created_at DESC, id DESC LIMIT 50', [req.user.id]);
  const { unread } = await one('SELECT count(*)::int AS unread FROM notifications WHERE user_id=$1 AND NOT is_read', [req.user.id]);
  res.json({ items, unread });
});

me.post('/notifications/read-all', async (req, res) => {
  await query('UPDATE notifications SET is_read=TRUE WHERE user_id=$1', [req.user.id]);
  res.status(204).end();
});

me.post('/notifications/:id/read', async (req, res) => {
  await query('UPDATE notifications SET is_read=TRUE WHERE id=$1 AND user_id=$2', [idParam(req.params.id), req.user.id]);
  res.status(204).end();
});

me.post('/telegram-link', async (req, res) => {
  if (!config.botUsername) return res.json({ url: null });
  await query("DELETE FROM tokens WHERE user_id=$1 AND type='tglink'", [req.user.id]);
  const token = await createToken(req.user.id, 'tglink', 15);
  res.json({ url: `https://t.me/${config.botUsername}?start=link_${token}` });
});

me.delete('/telegram-link', async (req, res) => {
  await query('UPDATE users SET telegram_id=NULL WHERE id=$1', [req.user.id]);
  res.status(204).end();
});
