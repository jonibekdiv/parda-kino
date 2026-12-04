# Internetga joylash (.uz domen, HTTPS, bot 24/7)

Quyidagi akkaunt, to'lov va token ishlarini o'zingiz bajarasiz.

## 1. Domen va server
1. `.uz` registratoridan (ro'yxat: cctld.uz) domen tanlab ro'yxatdan o'tkazing. "Parda" faqat ishchi nom, bandligini o'zingiz tekshiring.
2. Ubuntu VPS oling (kamida 1 GB RAM, imkon bo'lsa 2 GB).
3. DNS'da `A` yozuvlari: `@` va `www` -> VPS IP manzili.

## 2. Telegram bot
1. @BotFather -> `/newbot` -> token va username oling.
2. Majburiy obuna kanallariga botni **administrator** qilib qo'shing.
3. O'z Telegram ID'ingizni `ADMIN_TELEGRAM_IDS` ga yozing (yoki saytdagi admin profilida "Telegramni bog'lash").

## 3. Serverda
```bash
curl -fsSL https://get.docker.com | sh
git clone <sizning-repo> parda && cd parda
cp .env.example .env && nano .env
docker compose up -d --build
docker compose logs -f app
```
`.env` da majburiy: `DOMAIN`, `POSTGRES_PASSWORD` (faqat harf va raqam), `JWT_SECRET` (`openssl rand -hex 32`), `ADMIN_EMAIL`, `ADMIN_PASSWORD` (10+ belgi), `BOT_TOKEN`, `BOT_USERNAME`, `SMTP_*`.

HTTPS sertifikatni Caddy o'zi oladi. `restart: always` tufayli sayt va bot server qayta yonganda ham ishga tushadi. Bitta tokenli bot faqat bitta joyda ishlashi kerak (serverda ishlayotganda lokal `.env` dan `BOT_TOKEN` ni olib tashlang).

## 4. Email
SMTP xizmatidan (domeningiz pochtasi yoki transactional email servisi) host, login va parol oling. SMTP bo'lmasa production'da tasdiqlash xatlari yuborilmaydi.

## 5. Kino fayllari
Botga videoni `/attach KINO_ID` izohi bilan yuboring. Fayl Telegram serverida qoladi, bazada faqat `file_id` saqlanadi. `file_id` bo'lmasa bot `download_url` havolasini yuboradi.

## 6. Google Search Console
1. Domenni qo'shing, "HTML tag" qiymatini `GOOGLE_SITE_VERIFICATION` ga yozing (yoki DNS TXT usuli).
2. `https://domen.uz/sitemap.xml` ni yuboring.

## 7. Zaxira nusxa
```bash
docker compose exec -T db pg_dump -U parda parda > backup.sql
```

## 8. Vercel + Supabase varianti

Vercel serverless muhit: bot webhook orqali ishlaydi (avtomatik ro'yxatdan o'tadi), yuklangan rasm va subtitrlar bazada saqlanadi (4 MB gacha), video fayl yuklanmaydi (URL kiritiladi yoki Telegram file_id ishlatiladi). Rate limit har bir funksiya nusxasida alohida hisoblanadi.

Vercel loyiha sozlamalari -> Environment Variables:

| O'zgaruvchi | Qiymat |
|---|---|
| `DATABASE_URL` | Supabase -> Connect -> **Transaction pooler** manzili (parol bilan) |
| `DATABASE_CA` | Supabase -> Database -> Settings -> SSL certificate (fayl matni to'liq) |
| `JWT_SECRET` | kamida 32 belgili tasodifiy matn |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | birinchi admin (parol 10+ belgi) |
| `BOT_TOKEN`, `BOT_USERNAME` | ixtiyoriy, @BotFather dan |
| `SMTP_*`, `MAIL_FROM` | ixtiyoriy, email xatlari uchun |
| `CLIENT_URL` | faqat o'z domeningiz ulanganda: `https://domen.uz` |

O'zgaruvchilar saqlangach Deployments -> Redeploy bosing.
