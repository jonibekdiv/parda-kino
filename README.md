# Parda — kino platformasi

Ochiq litsenziyali filmlarni tomosha qilish, baholash va Telegram bot orqali olish uchun full stack web ilova.

**Ishlaydigan sayt:** https://parda-kino.vercel.app

## Imkoniyatlar

- Bosh sahifa bo'limlari, katalog: qidiruv, janr/yil/davlat/til filtrlari, saralash, pagination
- Video player: ovoz, fullscreen, sifat tanlash, subtitr, davom ettirish, tavsiyalar
- Ro'yxatdan o'tish, email tasdiqlash, parolni tiklash va o'zgartirish, JWT + refresh cookie, rollar
- Shaxsiy kabinet, sevimlilar, 1–10 reyting, izoh va javoblar, shikoyat, spam filtri, bildirishnomalar
- Admin panel: statistika, kinolar, janrlar, foydalanuvchilar, izohlar, shikoyatlar, bot, e'lonlar
- Telegram bot: qidiruv, majburiy obuna, kinoni yuborish, yuklab olish tarixi
- Uch til (uz/ru/en; admin panel o'zbekcha), dark/light, moslashuvchan dizayn
- Jonli qidiruv (`/`), kino kodi, tasodifiy kino, TOP 10, to'plamlar, yosh chegarasi
- "Keyinroq ko'raman" va "Ko'rdim" ro'yxatlari, kino buyurtma qilish
- Telegram orqali kirish, telefonga ilova qilib o'rnatish (PWA)
- SEO: title/description/Open Graph/canonical, `sitemap.xml`, `robots.txt`

## Texnologiyalar

React 19, Vite, React Router, TanStack Query, Axios, Context API · Node.js, Express 5, zod, JWT, bcrypt, Helmet, express-rate-limit, Multer, Nodemailer · PostgreSQL (lokalda PGlite) · Telegraf · Swagger · Docker, Caddy

## Lokal ishga tushirish

Node.js 22 yoki yangiroq kerak. Database o'rnatish shart emas.

```bash
npm install
cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
npm run dev
```

- Sayt: http://localhost:5173
- API hujjati (Swagger): http://localhost:4000/api/docs
- `.env` da `ADMIN_PASSWORD` bo'sh bo'lsa, birinchi ishga tushishda admin paroli konsolga bir marta chiqadi.
- Kompyuterda xotira kam bo'lsa (`Fatal process out of memory`), bitta jarayonda ishlating: `npm run build`, `.env` da `CLIENT_URL=http://localhost:4000`, keyin `npm start`.

## Test

```bash
npm test
```

Auth, parol tiklash, filtr/pagination, SQL injection, sevimlilar, reyting, izoh, admin huquqlari, fayl yuklash, SEO va bot obuna mantig'i tekshiriladi.

## Tuzilma

```
client/src      React: pages/, components/, admin/, auth.jsx, ui.jsx, i18n.js
server/src      routes/ (REST API), bot/ (Telegram), db/ (schema, seed), lib/, services/
server/test     API va bot testlari
docs/           database diagrammasi, deploy, himoya qo'llanmasi
```

## Hujjatlar

- [Database diagrammasi](docs/database.md)
- [Deploy va .uz domen](docs/deploy.md)
- [Himoya qo'llanmasi](docs/himoya.md)
- API: `/api/docs` va `/api/openapi.json` (Postman'ga import qilish mumkin)

## Screenshotlar

### Bosh sahifa

![Bosh sahifa](docs/screenshots/bosh-sahifa.jpg)

### Katalog

![Katalog](docs/screenshots/katalog.jpg)

### Kino sahifasi

![Kino sahifasi](docs/screenshots/kino.jpg)

### Admin panel

![Admin panel](docs/screenshots/admin.jpg)

### Telefon

<img src="docs/screenshots/mobil.jpg" alt="Telefon ko'rinishi" width="300">

## Kontent litsenziyasi

Namuna filmlar © Blender Foundation (blender.org), Creative Commons Attribution; videolar Wikimedia Commons'dan oqim sifatida olinadi. Namuna subtitrlar haqiqiy tarjima emas. Faqat tarqatishga huquqingiz bor kontent yuklang.
