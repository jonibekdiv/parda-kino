# Himoya qo'llanmasi

Har javob yonida ko'rsatilgan faylni ochib, kodni o'zingiz o'qib chiqing.

## So'rov qanday yuradi?
React sahifa -> `useQuery` -> Axios (`client/src/api.js`) -> `/api/...` -> Express (`server/src/app.js`: Helmet, CORS, rate limit) -> router -> `parse()` (tekshiruv) -> SQL -> JSON -> React Query keshlaydi va ekranga chiqaradi.
Lokalda Vite `/api` ni 4000-portga proksi qiladi, serverda Express React build'ni o'zi tarqatadi.

## Autentifikatsiya (`routes/auth.js`, `lib/auth.js`)
- **Parol:** bcrypt bilan hash (12 raund), ochiq parol saqlanmaydi.
- **Access token:** JWT, 15 daqiqa, faqat brauzer xotirasida.
- **Refresh token:** tasodifiy qator, `httpOnly` + `SameSite=Strict` cookie, bazada faqat SHA-256 hash; har ishlatilganda almashadi.
- **401 bo'lsa:** Axios interceptor sessiyani yangilab so'rovni takrorlaydi.
- **Email tasdiqlash / parol tiklash:** bir martalik, muddatli token (`tokens` jadvali).
- **Rollar:** `requireAuth` -> `requireAdmin`. Frontenddagi `Protected` faqat qulaylik, haqiqiy himoya backendda.

## Xavfsizlik
| Xavf | Himoya |
|---|---|
| SQL Injection | Parametrli so'rovlar (`$1`), `ORDER BY` faqat ruxsat etilgan ro'yxatdan |
| XSS | React matnni escape qiladi, CSP (Helmet), URL maydonlarida faqat http(s), SEO meta escape |
| Brute force / spam | express-rate-limit, izoh filtri (`routes/comments.js`) |
| Zararli fayl | kengaytma + MIME + fayl boshidagi baytlar + hajm (`lib/upload.js`) |
| Maxfiy kalitlar | `.env`, `.gitignore` |

## Qidiruv, filter, pagination (`services/movies.js`)
Har filter `WHERE` shartiga qo'shiladi, `LIMIT/OFFSET` bilan sahifalanadi. Frontendda filterlar URL'da turadi, shuning uchun havolani ulashish mumkin.

## Reyting va sevimlilar
`PRIMARY KEY (user_id, movie_id)` takrorlanishga yo'l qo'ymaydi. Baho o'zgarganda tranzaksiya ichida o'rtacha qayta hisoblanadi.

## Video player (`components/Player.jsx`)
HTML5 `<video>` + o'z boshqaruv tugmalari. Sifat almashganda vaqt eslab qolinadi. Har 10 soniyada va pauzada pozitsiya saqlanadi (mehmon: localStorage, foydalanuvchi: baza).

## Telegram (`bot/index.js`, `bot/service.js`)
1. Saytdagi tugma: `t.me/bot?start=movie_ID`.
2. Bot ID bo'yicha kinoni bazadan oladi.
3. `getChatMember` bilan har faol kanalga obunani tekshiradi (bot kanalda admin bo'lishi shart; tekshirib bo'lmasa kino berilmaydi).
4. Obuna bo'lsa `sendVideo(file_id)` yoki ruxsatli havola, tarix `downloads` ga yoziladi.

## Namoyish tartibi
1. `npm run dev` (yoki saytni ochish) → 2. Ro'yxatdan o'tish va emailni tasdiqlash → 3. Qidiruv va filter → 4. Kino ko'rish, sifat va subtitr → 5. Sevimli, reyting, izoh, javob → 6. Admin: kino qo'shish, yashirish, bloklash → 7. Bot: kino olish, obunani tekshirish → 8. `/api/docs` va database jadvallari → 9. `npm test`.

## O'zingizni sinab ko'ring
- Refresh token nega `localStorage` da emas?
- `ON CONFLICT DO NOTHING` nima uchun kerak?
- Yashirilgan kino sitemap va katalogda nega ko'rinmaydi?
- Bot kanalda admin bo'lmasa nima bo'ladi?

## Kino kodi va Telegram ombori (`bot/service.js`, `routes/stream.js`)
- Kodi = kinoning ID raqami. Botga raqam yuborilsa, obuna tekshiriladi va kino keladi.
- Admin botga video yuboradi (izoh: `Nomi | yil`), kino saytga qo'shiladi. Baza faqat `file_id` saqlaydi, video Telegram'da turadi.
- Saytda ijro: `/api/stream/ID` Telegram'dan bo'lakni olib beradi (Range). Bot tokeni brauzerga chiqmaydi.
- Cheklov: Bot API faylni 20 MB gacha qaytaradi.
