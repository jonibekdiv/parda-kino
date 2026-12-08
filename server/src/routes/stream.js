// Telegram'da saqlangan videoni saytga uzatadi (bo'laklab, Range so'rovlari bilan)
import { Router } from 'express';
import { one } from '../db/index.js';
import { idParam, HttpError } from '../lib/http.js';
import { telegramFile, MAX_STREAM_BYTES } from '../services/telegramFiles.js';

export const stream = Router();
const CHUNK = 3 * 1024 * 1024; // Vercel javob hajmi cheklovidan kichik
const TYPES = { webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska' };

stream.get('/:id', async (req, res) => {
  const movie = await one('SELECT telegram_file_id FROM movies WHERE id=$1 AND NOT is_hidden', [idParam(req.params.id)]);
  const file = movie?.telegram_file_id && (await telegramFile(movie.telegram_file_id));
  if (!file || file.size > MAX_STREAM_BYTES) throw new HttpError(404, 'Video saytda ijro etish uchun mavjud emas', 'NOT_FOUND');

  const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || 'bytes=0-');
  if (!match) return res.status(416).set('Content-Range', `bytes */${file.size}`).end();
  const [, from, to] = match;
  const start = from ? Number(from) : Math.max(0, file.size - Number(to || file.size));
  const end = Math.min(from && to ? Number(to) : file.size - 1, start + CHUNK - 1, file.size - 1);
  if (start > end) return res.status(416).set('Content-Range', `bytes */${file.size}`).end();

  const upstream = await fetch(file.url, { headers: { Range: `bytes=${start}-${end}` } });
  if (!upstream.ok) throw new HttpError(502, 'Telegram faylni bermadi');
  let data = Buffer.from(await upstream.arrayBuffer());
  if (upstream.status !== 206) data = data.subarray(start, end + 1); // Range e'tiborsiz qoldirilgan bo'lsa

  res.status(206).set({
    'Content-Type': TYPES[file.path.split('.').pop().toLowerCase()] || 'video/mp4',
    'Content-Range': `bytes ${start}-${end}/${file.size}`,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600',
  });
  res.send(data);
});
