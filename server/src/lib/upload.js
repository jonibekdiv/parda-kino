// Fayl yuklash: format (kengaytma + MIME + fayl boshidagi baytlar) va hajm tekshiriladi
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { config } from '../config.js';
import { HttpError } from './http.js';

const MB = 1024 * 1024;
const startsWith = (buf, hex, offset = 0) => buf.subarray(offset, offset + hex.length / 2).toString('hex') === hex;

const KINDS = {
  image: {
    max: 5 * MB,
    types: { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' },
    magic: (b) => startsWith(b, 'ffd8ff') || startsWith(b, '89504e47') || startsWith(b, '57454250', 8),
  },
  video: {
    max: 2048 * MB,
    types: { '.mp4': 'video/mp4', '.webm': 'video/webm' },
    magic: (b) => startsWith(b, '66747970', 4) || startsWith(b, '1a45dfa3'),
  },
  subtitle: {
    max: 1 * MB,
    types: { '.vtt': 'text/vtt' },
    magic: (b) => b.toString('utf8').replace(/^﻿/, '').startsWith('WEBVTT'),
  },
};

export function upload(kind) {
  const rule = KINDS[kind];
  const middleware = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => {
        fs.mkdirSync(config.uploadDir, { recursive: true });
        cb(null, config.uploadDir);
      },
      // foydalanuvchi bergan nom ishlatilmaydi (path traversal'dan himoya)
      filename: (req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase()),
    }),
    limits: { fileSize: rule.max, files: 1 },
    fileFilter: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const mimeOk = kind === 'subtitle' || file.mimetype === rule.types[ext];
      if (rule.types[ext] && mimeOk) cb(null, true);
      else cb(new HttpError(400, `Ruxsat etilgan formatlar: ${Object.keys(rule.types).join(', ')}`, 'UPLOAD'));
    },
  }).single('file');

  const verify = (req, res, next) => {
    if (!req.file) throw new HttpError(400, 'Fayl tanlanmagan', 'UPLOAD');
    const head = Buffer.alloc(16);
    const fd = fs.openSync(req.file.path, 'r');
    fs.readSync(fd, head, 0, 16, 0);
    fs.closeSync(fd);
    if (!rule.magic(head)) {
      fs.unlinkSync(req.file.path);
      throw new HttpError(400, 'Fayl mazmuni formatiga mos emas', 'UPLOAD');
    }
    req.fileUrl = `/uploads/${req.file.filename}`;
    next();
  };
  return [middleware, verify];
}
