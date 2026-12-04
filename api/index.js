// Vercel serverless funksiyasi: bitta Express ilova barcha API, SEO va yuklangan fayl so'rovlarini bajaradi
let ready;

async function start() {
  const { config } = await import('../server/src/config.js');
  const { initDb } = await import('../server/src/db/index.js');
  const { seed } = await import('../server/src/db/seed.js');
  const { createApp } = await import('../server/src/app.js');
  const { registerWebhook } = await import('../server/src/bot/webhook.js');
  await initDb();
  await seed();
  if (process.env.VERCEL_ENV === 'production' && config.botToken) {
    await registerWebhook().catch((e) => console.error('Webhook:', e.message));
  }
  return createApp();
}

export default async function handler(req, res) {
  let app;
  try {
    ready ??= start();
    app = await ready;
  } catch (error) {
    ready = undefined;
    console.error('Ishga tushmadi:', error.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'Server hali sozlanmagan: DATABASE_URL, DATABASE_CA va JWT_SECRET ni tekshiring' }));
  }
  return app(req, res);
}
