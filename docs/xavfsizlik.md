# Xavfsizlik auditi hisoboti — Parda

Sana: 2026-12-12. Qamrov: React frontend, Express API, PostgreSQL (Supabase), Telegram bot, Vercel sozlamalari.
Bu kodni ko'rib chiqish va buzmaydigan testlar. Mustaqil pentest o'rnini bosmaydi.

## A. Umumiy holat

| Komponent | Himoya |
|---|---|
| Kirish | bcrypt (12), JWT 15 daqiqa, aylanadigan refresh token (httpOnly, SameSite=Strict, bazada faqat hash), 2 bosqichli kirish (TOTP) |
| Ruxsatlar | har bir admin yo'li serverda `requireAuth` + `requireAdmin`; rol har so'rovda bazadan o'qiladi |
| Kiritma | zod sxemalari, parametrli SQL, `safeUrl` (faqat http/https va o'z fayllarimiz) |
| Fayllar | kengaytma + MIME + fayl boshidagi baytlar, hajm cheklovi, tasodifiy nom |
| Baza | TLS (CA tekshiriladi), barcha jadvallarda RLS |
| Sarlavhalar | CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, COOP |

## B, C. Topilgan zaifliklar

| # | Daraja | Muammo | Holat |
|---|---|---|---|
| 1 | High | Admin uchun 2 bosqichli kirish yo'q edi | Tuzatildi (yoqish admin qo'lida) |
| 2 | Medium | Bosh sahifa va statik fayllarda CSP, X-Frame-Options, nosniff yo'q edi (faqat API'da bor edi) | Tuzatildi |
| 3 | Medium | Hisob bo'yicha urinishlar cheklanmagan (faqat IP bo'yicha, serverless'da har nusxada alohida) | Tuzatildi: 10 ta xato → 15 daqiqa qulf |
| 4 | Medium | Admin harakatlari va muvaffaqiyatsiz kirishlar yozilmas edi | Tuzatildi: `audit_log`, admin → Xavfsizlik jurnali |
| 5 | Medium | Sayt manzili hali ochilmaydigan `pardakino.uz` bo'lib qolgan: botdagi havolalar ishlamaydi, webhook qayta o'rnatilmaydi | Tuzatildi: Vercel'da `CLIENT_URL` sozlandi |
| 6 | Low | `refresh`/`logout` uchun faqat SameSite himoyasi | Tuzatildi: Origin tekshiruvi |
| 7 | Low | Cookie `Secure` va tiklash havolasini yashirish `NODE_ENV`ga bog'liq edi | Tuzatildi: serverless'da doim yoqiq |
| 8 | Low | Webhook maxfiy sarlavhasi oddiy taqqoslanardi | Tuzatildi: `timingSafeEqual` |
| 9 | Low | `frame-ancestors 'self'`, tashqi shrift so'rovi (Google Fonts) | Tuzatildi: `'none'`, shriftlar o'z serverimizdan |
| 10 | Info | Ro'yxatdan o'tishda email bandligi ma'lum bo'ladi | Qoldirildi (foydalanuvchiga qulaylik) |
| 11 | Info | `/api/docs` hamma uchun ochiq | Qoldirildi (kurs talabi: API hujjati) |

SQL Injection, XSS (`dangerouslySetInnerHTML` yo'q), IDOR, path traversal, open redirect: testda zaiflik topilmadi.
Git tarixida maxfiy kalit topilmadi. `npm audit`: 0 zaiflik.

## D. O'zgartirilgan fayllar

Server: `lib/security.js` (yangi), `lib/auth.js`, `lib/mailer.js`, `routes/auth.js`, `routes/admin.js`, `routes/extra.js`,
`routes/movies.js`, `app.js`, `bot/webhook.js`, `db/schema.sql`, `test/security.test.js` (yangi).
Frontend: `components/Mfa.jsx`, `admin/SecurityLog.jsx` (yangi), `auth.jsx`, `pages/Auth.jsx`, `pages/Profile.jsx`,
`components/TelegramLogin.jsx`, `admin/Admin.jsx`, `i18n.js`, `extra.css`, `index.html`.
Sozlama: `vercel.json`, `package-lock.json` (kichik yangilanishlar).

## E. Qilingan himoyalar

2 bosqichli kirish (kalit AES-256-GCM bilan shifrlanadi, kod bir marta ishlaydi), audit jurnali, hisob qulfi,
Origin tekshiruvi, qat'iy CSP va boshqa sarlavhalar, xavfsizlik hodisalarining JSON logi.

## F. Testlar

- `npm test`: 27/27 o'tdi (shundan 9 tasi xavfsizlik testi).
- Jonli sayt: admin API mehmonga 401, boshqa saytdan refresh 403, HTTP → HTTPS 308.
- Mozilla Observatory (2026-12-12): **A+, 125 ball, 12/12 test**.
- Lokal brauzer: 2 bosqichli kirish va jurnal ishladi.

## G. Qolgan xavflar

- Admin 2 bosqichli kirishni o'zi yoqmaguncha, himoya faqat parolda.
- Rate limit xotirada: serverless'da har nusxa alohida sanaydi (hisob qulfi bazada, u umumiy).
- Hisob qulfidan foydalanib, birovni 15 daqiqaga kiritmay qo'yish mumkin.
- Parol o'zgarsa ham eski access token 15 daqiqagacha amal qiladi.
- Server bazaga egasi nomidan ulanadi (eng kam huquqli rol emas).
- SMTP sozlanmagan: email tasdiqlash va parol tiklash xatlari bormaydi.
- CSP'da `style-src 'unsafe-inline'` va rasm/video uchun `https:` ochiq.
- CAPTCHA yo'q; avtomatik ogohlantirish yo'q, jurnalni qo'lda ko'rish kerak.

## H. Deploy bo'yicha tavsiyalar

1. Domen ishlagach Vercel → Environment Variables'da `CLIENT_URL` ni `https://pardakino.uz` ga almashtirib, qayta deploy qiling.
2. Admin hisobida 2 bosqichli kirishni yoqing: Kabinet → Parol. Telefonni yo'qotsangiz, bazada `mfa_enabled=false` qilinadi.
3. Uzun, boshqa joyda ishlatilmagan admin paroli qo'ying.
4. `JWT_SECRET` o'zgartirilsa, 2 bosqichli kirishni qayta yoqish kerak (yoki oldindan alohida `MFA_KEY` qo'shing).
5. GitHub, Vercel, Supabase va Ahost hisoblarida ham 2FA yoqing.
6. Supabase tarifingizda avtomatik zaxira borligini tekshiring; bo'lmasa vaqti-vaqti bilan eksport qiling.
7. GitHub'da Dependabot'ni yoqing.

## I. OWASP Top 10 bo'yicha ro'yxat

| Kategoriya | Holat |
|---|---|
| Broken Access Control | ✅ server tekshiruvi, IDOR testlari |
| Security Misconfiguration | ✅ sarlavhalar, to'g'ri sayt manzili |
| Software Supply Chain | ✅ lock fayl, `npm audit`; Dependabot tavsiya |
| Cryptographic Failures | ✅ bcrypt, TLS, AES-GCM |
| Injection | ✅ parametrli so'rovlar, zod |
| Insecure Design | ✅ qulf, limitlar; ⚠️ CAPTCHA yo'q |
| Authentication Failures | ✅ 2FA, qulf, token aylanishi |
| Software and Data Integrity | ✅ tashqi skript yo'q (`script-src 'self'`) |
| Logging and Alerting | ✅ jurnal; ⚠️ avtomatik ogohlantirish yo'q |
| Exceptional Conditions | ✅ umumiy xato xabari, ichki tafsilot chiqmaydi |

## J. Mozilla Observatory tayyorligi

✅ CSP · ✅ HSTS · ✅ X-Content-Type-Options · ✅ X-Frame-Options / frame-ancestors · ✅ Referrer-Policy ·
✅ Secure cookie · ✅ HTTPS yo'naltirish. Natija: A+ (domen ulangach `pardakino.uz` uchun qayta tekshiring).
