import { config } from './config.js';
import { initDb, closeDb, query } from './db/index.js';
import { createApp } from './app.js';
import { startBot } from './bot/index.js';
import { seed } from './db/seed.js';

await initDb();
await seed(); // bo'sh bazaga boshlang'ich janrlar, namuna kinolar va admin qo'shadi
await query('DELETE FROM tokens WHERE expires_at < now()');

const server = createApp().listen(config.port, () => console.log(`API: http://localhost:${config.port}  |  Hujjat: http://localhost:${config.port}/api/docs`));
const bot = await startBot();

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    try {
      bot?.stop(signal);
    } catch { /* bot hali ulanmagan bo'lishi mumkin */ }
    server.close();
    await closeDb();
    process.exit(0);
  });
}
