// Boshlang'ich ma'lumotlar. Videolar: Blender Foundation ochiq filmlari (Creative Commons Attribution), Wikimedia Commons'dan.
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { initDb, closeDb, query, one } from './index.js';
import { slugify } from '../lib/slug.js';

const GENRES = [
  ['animation', 'Animatsiya', 'Анимация', 'Animation'],
  ['adventure', 'Sarguzasht', 'Приключения', 'Adventure'],
  ['fantasy', 'Fentezi', 'Фэнтези', 'Fantasy'],
  ['comedy', 'Komediya', 'Комедия', 'Comedy'],
  ['sci-fi', 'Fantastika', 'Фантастика', 'Sci-Fi'],
  ['drama', 'Drama', 'Драма', 'Drama'],
  ['family', 'Oilaviy', 'Семейный', 'Family'],
];

const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons';
const video = (dir, file, q) => `${COMMONS}/transcoded/${dir}/${file}/${file}.${q}.vp9.webm`;
const poster = (dir, file) => `https://thumb.wikimedia.org/wikipedia/commons/thumb/${dir}/${file}/500px-${file}.jpg`;

// Blender Foundation rasmiy posterlari (Creative Commons Attribution), Wikimedia Commons
const officialPoster = (path) => `https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}/500px-${path.split('/').pop()}`;

const MOVIES = [
  { title: 'Big Buck Bunny', age: 6, art: 'c/c5/Big_buck_bunny_poster_big.jpg', year: 2008, min: 10, director: 'Sacha Goedegebure', genres: ['animation', 'comedy', 'family'], langs: [], subs: ['uz', 'ru', 'en'], rec: true, dir: 'c/c0', file: 'Big_Buck_Bunny_4K.webm', yt: 'aqz-KE-bpKQ',
    uz: 'Beozor va ulkan quyon o\'rmondagi uchta shumtaka kemiruvchidan o\'z usulida o\'ch oladi.', ru: 'Добродушный кролик-великан по-своему проучит трёх лесных хулиганов.', en: 'A gentle giant rabbit gets even with three bullying rodents in his own way.' },
  { title: 'Sintel', age: 12, art: '8/8f/Sintel_poster.jpg', year: 2010, min: 15, director: 'Colin Levy', actors: ['Halina Reijn', 'Thom Hoffman'], genres: ['animation', 'fantasy', 'adventure'], langs: ['en'], subs: ['uz', 'ru', 'en'], rec: true, dir: 'f/f1', file: 'Sintel_movie_4K.webm', yt: 'eRsGyueVLvQ',
    uz: 'Yolg\'iz qiz Sintel o\'zi asrab olgan ajdarcha do\'stini izlab uzoq va xavfli safarga chiqadi.', ru: 'Одинокая девушка Синтел отправляется в опасный путь на поиски своего друга-дракончика.', en: 'A lonely girl named Sintel sets out on a dangerous quest to find her baby dragon.' },
  { title: 'Tears of Steel', age: 12, art: '7/70/Tos-poster.png', year: 2012, min: 12, director: 'Ian Hubert', actors: ['Derek de Lint', 'Sergio Hasselbaink', 'Rogier Schippers'], genres: ['sci-fi', 'drama'], langs: ['en'], subs: ['uz', 'ru'], rec: true, dir: 'c/cb', file: 'Tears_of_Steel_1080p.webm', yt: 'R6MlUcmOul8',
    uz: 'Kelajakdagi Amsterdamda bir guruh odamlar robotlardan dunyoni qutqarish uchun o\'tmishdagi voqeani qayta jonlantiradi.', ru: 'В Амстердаме будущего группа людей пытается спасти мир от роботов, воссоздавая момент из прошлого.', en: 'In a future Amsterdam, a group tries to save the world from robots by re-staging a moment from the past.' },
  { title: 'Elephants Dream', age: 6, art: '0/0c/ElephantsDreamPoster.jpg', year: 2006, min: 11, director: 'Bassam Kurdali', genres: ['animation', 'sci-fi'], langs: ['en'], subs: ['en'], qualities: ['240p'], dir: 'd/d5', file: 'Elephants_Dream.ogv', yt: 'TLkA0RELQ1g',
    uz: 'Ikki qahramon g\'alati va ulkan mexanizm ichida sayohat qiladi.', ru: 'Двое героев путешествуют внутри странного гигантского механизма.', en: 'Two characters explore the inside of a strange, endless machine.' },
  { title: 'Cosmos Laundromat', age: 12, art: 'c/c5/CosmosLaundromatPoster.jpg', year: 2015, min: 12, director: 'Mathieu Auvray', genres: ['animation', 'comedy', 'fantasy'], langs: ['en'], subs: ['ru'], dir: '3/36', file: 'Cosmos_Laundromat_-_First_Cycle_-_Official_Blender_Foundation_release.webm', yt: 'Y-rmzh0PI3c',
    uz: 'Hayotdan charchagan qo\'y Franck sirli notanishdan yangi hayotlar taklifini oladi.', ru: 'Уставший от жизни баран Франк получает от незнакомца предложение прожить новые жизни.', en: 'Franck, a depressed sheep, is offered new lives by a mysterious stranger.' },
  { title: 'Spring', age: 6, art: '2/25/Spring2019AlphaPosterBlender.jpg', year: 2019, min: 8, director: 'Andy Goralczyk', genres: ['animation', 'fantasy', 'family'], langs: [], subs: ['uz'], dir: 'a/a5', file: 'Spring_-_Blender_Open_Movie.webm', yt: 'WhWc3b3KhnY',
    uz: 'Cho\'pon qiz va uning iti bahorni qaytarish uchun qadimiy ruhlarga ro\'para keladi.', ru: 'Пастушка и её пёс встречаются с древними духами, чтобы вернуть весну.', en: 'A shepherd girl and her dog face ancient spirits to bring back spring.' },
  { title: 'Sprite Fright', age: 16, art: 'e/e5/Sprite_Fright-movie_poster.jpg', year: 2021, min: 10, director: 'Matthew Luhn', genres: ['animation', 'comedy'], langs: ['en'], subs: ['en'], rec: true, dir: '7/74', file: 'Sprite_Fright_-_Open_Movie_by_Blender_Studio.webm', yt: '_cMxraX_5RE',
    uz: 'O\'rmonga dam olishga kelgan shovqinli o\'smirlar kichkina o\'rmon jonzotlarining g\'azabiga uchraydi.', ru: 'Шумные подростки в лесу навлекают на себя гнев маленьких лесных существ.', en: 'Rowdy teenagers in the woods anger some tiny forest creatures.' },
];

const SUB_LABEL = { uz: 'O\'zbekcha (namuna)', ru: 'Русский (пример)', en: 'English (sample)' };

// boshlang'ich to'plamlar (faqat bittasi ham bo'lmasa)
async function seedCollections() {
  if (await one('SELECT 1 FROM collections LIMIT 1')) return;
  const list = [
    ['blender', 'Blender ochiq filmlari', 'Открытые фильмы Blender', 'Blender open movies', MOVIES.map((m) => slugify(`${m.title}-${m.year}`))],
    ['family', 'Oila bilan tomosha', 'Для всей семьи', 'Family night', ['big-buck-bunny-2008', 'spring-2019', 'elephants-dream-2006']],
  ];
  for (const [slug, uz, ru, en, slugs] of list) {
    const { id } = await one('INSERT INTO collections (slug, name_uz, name_ru, name_en) VALUES ($1,$2,$3,$4) RETURNING id', [slug, uz, ru, en]);
    await query('INSERT INTO collection_movies (collection_id, movie_id) SELECT $1, id FROM movies WHERE slug = ANY($2)', [id, slugs]);
  }
}

export async function seed() {
  if (!(await one('SELECT 1 FROM genres LIMIT 1'))) {
    for (const g of GENRES) await query('INSERT INTO genres (slug, name_uz, name_ru, name_en) VALUES ($1,$2,$3,$4)', g);
    for (const [i, m] of MOVIES.entries()) {
      const sources = (m.qualities || ['1080p', '480p', '240p']).map((q) => [q, video(m.dir, m.file, q)]);
      const row = await one(
        `INSERT INTO movies (slug, title, original_title, year, country, languages, is_translated, duration_min, director, actors,
           description_uz, description_ru, description_en, poster_url, backdrop_url, trailer_url, download_url, license_note, is_recommended, created_at)
         VALUES ($1,$2,$2,$3,'Niderlandiya',$4,$5,$6,$7,$8,$9,$10,$11,$18,$12,$13,$14,$15,$16, now() - make_interval(mins => $17)) RETURNING id`,
        [slugify(`${m.title}-${m.year}`), m.title, m.year, m.langs, m.subs.some((s) => s !== 'en'), m.min, m.director, m.actors || [],
          m.uz, m.ru, m.en, poster(m.dir, m.file), `https://www.youtube.com/watch?v=${m.yt}`, (sources[1] ?? sources[0])[1],
          '© Blender Foundation | blender.org — Creative Commons Attribution', !!m.rec, MOVIES.length - i, officialPoster(m.art)],
      );
      for (const slug of m.genres) await query('INSERT INTO movie_genres (movie_id, genre_id) SELECT $1, id FROM genres WHERE slug=$2', [row.id, slug]);
      await query('UPDATE movies SET age_rating=$1 WHERE id=$2', [m.age, row.id]);
      for (const [q, url] of sources) await query('INSERT INTO video_sources (movie_id, quality, url) VALUES ($1,$2,$3)', [row.id, q, url]);
      for (const lang of m.subs) await query('INSERT INTO subtitles (movie_id, lang, label, url) VALUES ($1,$2,$3,$4)', [row.id, lang, SUB_LABEL[lang], `/subs/sample.${lang}.vtt`]);
    }
  }
  await seedCollections();
  if (!(await one("SELECT 1 FROM users WHERE role='admin' LIMIT 1"))) {
    if (config.isProd && config.adminPassword.length < 10) {
      console.warn('Admin yaratilmadi: .env faylida ADMIN_PASSWORD (kamida 10 belgi) bering');
      return;
    }
    const password = config.adminPassword || `Parda-${crypto.randomBytes(6).toString('hex')}1`;
    await query(
      `INSERT INTO users (email, password_hash, first_name, role, email_verified) VALUES ($1,$2,'Admin','admin',TRUE)
       ON CONFLICT (email) DO UPDATE SET role='admin'`,
      [config.adminEmail.toLowerCase(), await bcrypt.hash(password, 12)],
    );
    if (!config.isTest) console.log(`Admin yaratildi: ${config.adminEmail}${config.adminPassword ? '' : `  parol: ${password}  (faqat bir marta ko'rsatiladi)`}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await initDb();
  await seed();
  await closeDb();
}
