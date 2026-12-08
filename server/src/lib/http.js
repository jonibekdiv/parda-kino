import { z } from 'zod';

export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Kiruvchi ma'lumotni zod sxemasi bo'yicha tekshiradi (input validation) */
export function parse(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new HttpError(400, `${issue.path.join('.') || 'input'}: ${issue.message}`, 'VALIDATION');
  }
  return result.data;
}

export const idParam = (value) => parse(z.coerce.number().int().positive().max(2147483647), value);
export const paging = { page: z.coerce.number().int().min(1).max(10000).default(1), limit: z.coerce.number().int().min(1).max(50).default(20) };
// javascript: kabi xavfli havolalarni o'tkazmaydi
export const safeUrl = z.string().trim().max(2000).refine((v) => v === '' || /^https?:\/\//i.test(v) || /^\/(uploads|subs)\/[\w.-]+$/.test(v) || /^\/api\/stream\/\d+$/.test(v), 'URL http(s) yoki /uploads/ bo\'lishi kerak');

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.name === 'MulterError') return res.status(400).json({ error: `Fayl qabul qilinmadi: ${err.code}`, code: 'UPLOAD' });
  const duplicate = err.code === '23505';
  const status = err.status || (duplicate ? 409 : err.code === '23503' ? 400 : 500);
  if (status >= 500) console.error(err);
  const message = status >= 500 ? 'Serverda xatolik yuz berdi' : duplicate ? 'Bunday yozuv allaqachon mavjud' : err.code === '23503' ? 'Bog\'langan yozuv topilmadi' : err.message;
  res.status(status).json({ error: message, code: status < 500 ? err.code : undefined });
}
