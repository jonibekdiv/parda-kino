import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import { config } from './config.js';
import { errorHandler } from './lib/http.js';
import { one } from './db/index.js';
import { telegramWebhook } from './bot/webhook.js';
import { auth } from './routes/auth.js';
import { movies } from './routes/movies.js';
import { comments } from './routes/comments.js';
import { me } from './routes/me.js';
import { admin } from './routes/admin.js';
import { seo } from './routes/seo.js';
import { stream } from './routes/stream.js';
import { extra } from './routes/extra.js';
import { openapi } from './docs/openapi.js';
import { audit, CSP, PERMISSIONS_POLICY } from './lib/security.js';

const AUDIT_FIELDS = ['title', 'role', 'isBlocked', 'isHidden', 'isActive', 'status', 'chatId', 'uz', 'en'];
const publicDir =path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  const https = config.serverless || (config.isProd && config.clientUrl.startsWith('https'));
  app.use(helmet({
    contentSecurityPolicy: { useDefaults: false, directives: { ...CSP, 'upgrade-insecure-requests': https ? [] : null } },
    frameguard: { action: 'deny' },
    strictTransportSecurity: { maxAge: 63072000, includeSubDomains: true },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));
  app.use((req, res, next) => {
    res.set('Permissions-Policy', PERMISSIONS_POLICY);
    next();
  });
  app.use(compression());
  app.use('/api', cors({ origin: config.clientUrl, credentials: true }));
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  app.use('/api', rateLimit({ windowMs: 15 * 60000, limit: 1000, standardHeaders: true, legacyHeaders: false, skip: () => config.isTest }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.get('/api/openapi.json', (req, res) => res.json(openapi));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));
  if (config.serverless) app.post('/api/telegram/webhook', telegramWebhook);
  app.use('/api/stream', stream);
  // admin tomonidan qilingan har bir o'zgartirish jurnalga yoziladi (so'rov tanasidan faqat xavfsiz maydonlar)
  app.use('/api/admin', (req, res, next) => {
    if (req.method !== 'GET') {
      res.on('finish', () => {
        if (!req.user || res.statusCode >= 400) return;
        const fields = Object.fromEntries(Object.entries(req.body || {}).filter(([k]) => AUDIT_FIELDS.includes(k)));
        audit(req, req.user.id, `${req.method} ${req.originalUrl.split('?')[0]}`, Object.keys(fields).length ? JSON.stringify(fields) : '');
      });
    }
    next();
  });
  app.use('/api', extra);
  app.use('/api/auth', auth);
  app.use('/api/movies', movies);
  app.use('/api/comments', comments);
  app.use('/api/me', me);
  app.use('/api/admin', admin);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Bunday API manzili yo\'q' }));

  const assets = { maxAge: '7d', index: false };
  app.use('/uploads', express.static(config.uploadDir, assets));
  if (config.serverless) {
    app.get('/uploads/:name', async (req, res) => {
      const file = await one('SELECT mime, data FROM files WHERE name=$1', [req.params.name]);
      if (!file) return res.status(404).end();
      res.set('Cache-Control', 'public, max-age=604800').type(file.mime).send(Buffer.from(file.data));
    });
  }
  app.use('/subs', express.static(path.join(publicDir, 'subs'), assets));
  app.use(seo);
  app.use(errorHandler);
  return app;
}
