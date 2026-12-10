// Swagger (OpenAPI 3) hujjati: /api/docs
const ENDPOINTS = `
post /auth/register Auth - {email,password,firstName,lastName} Ro'yxatdan o'tish
post /auth/login Auth - {email,password} Kirish
post /auth/refresh Auth - - Sessiyani yangilash (cookie)
post /auth/logout Auth - - Chiqish
get /auth/me Auth user - Joriy foydalanuvchi
post /auth/verify-email Auth - {token} Emailni tasdiqlash
post /auth/resend-verification Auth user - Tasdiqlash xatini qayta yuborish
post /auth/forgot-password Auth - {email} Parolni unutdim
post /auth/reset-password Auth - {token,password} Parolni tiklash
post /auth/change-password Auth user {currentPassword,newPassword} Parolni o'zgartirish
get /movies Kinolar - ?q,genre,year,country,language,sort,page,limit Katalog, qidiruv, filter, pagination
get /movies/home Kinolar - - Bosh sahifa bo'limlari
get /movies/filters Kinolar - - Filter qiymatlari
get /movies/{slug} Kinolar - - Kino tafsilotlari
post /movies/{id}/view Kinolar - - Ko'rishni hisoblash
put /movies/{id}/progress Kinolar user {position,duration} Ko'rish vaqtini saqlash
put /movies/{id}/favorite Sevimlilar user - Qo'shish
delete /movies/{id}/favorite Sevimlilar user - O'chirish
put /movies/{id}/rating Reyting user {score} Baholash (1-10)
delete /movies/{id}/rating Reyting user - Bahoni o'chirish
get /movies/{id}/comments Izohlar - - Izohlar
post /movies/{id}/comments Izohlar user {body,parentId} Izoh yoki javob yozish
patch /comments/{id} Izohlar user {body} Tahrirlash
delete /comments/{id} Izohlar user - O'chirish
post /comments/{id}/report Izohlar user {reason} Shikoyat
patch /me Kabinet user {firstName,lastName,bio} Profilni tahrirlash
post /me/avatar Kabinet user file Profil rasmi
get /me/favorites Kabinet user - Sevimlilar
get /me/history Kabinet user - Ko'rish tarixi
delete /me/history Kabinet user - Tarixni tozalash
get /me/continue Kabinet user - Davom ettirish
get /me/ratings Kabinet user - Reytinglarim
get /me/comments Kabinet user - Izohlarim
get /me/downloads Kabinet user - Yuklab olishlar
get /me/notifications Bildirishnomalar user - Ro'yxat
post /me/notifications/{id}/read Bildirishnomalar user - O'qildi
post /me/notifications/read-all Bildirishnomalar user - Hammasi o'qildi
post /me/telegram-link Kabinet user - Telegram bog'lash havolasi
delete /me/telegram-link Kabinet user - Telegramni uzish
get /admin/stats Admin admin - Statistika
get /admin/movies Admin admin ?q,page Barcha kinolar
get /admin/movies/{id} Admin admin - Tahrirlash uchun ma'lumot
post /admin/movies Admin admin {title,year,genreIds,sources} Kino qo'shish
put /admin/movies/{id} Admin admin {title,year} Kinoni yangilash
patch /admin/movies/{id}/visibility Admin admin {isHidden} Yashirish
delete /admin/movies/{id} Admin admin - O'chirish
post /admin/upload/image Admin admin file Poster yuklash
post /admin/upload/video Admin admin file Video yuklash
post /admin/upload/subtitle Admin admin file Subtitr yuklash
post /admin/genres Admin admin {uz,ru,en} Janr qo'shish
delete /admin/genres/{id} Admin admin - Janrni o'chirish
get /admin/users Admin admin ?q,page Foydalanuvchilar
get /admin/users/{id} Admin admin - Profil
patch /admin/users/{id} Admin admin {isBlocked,role} Bloklash va rol
get /admin/comments Admin admin ?q,page Izohlar
patch /admin/comments/{id} Admin admin {isHidden} Izohni yashirish
delete /admin/comments/{id} Admin admin - Izohni o'chirish
get /admin/reports Admin admin - Shikoyatlar
post /admin/reports/{id}/resolve Admin admin - Shikoyatni yopish
get /admin/channels Telegram admin - Majburiy kanallar
post /admin/channels Telegram admin {chatId,title,inviteUrl} Kanal qo'shish
patch /admin/channels/{id} Telegram admin {isActive} Yoqish/o'chirish
delete /admin/channels/{id} Telegram admin - Kanalni o'chirish
get /admin/downloads Telegram admin - Yuklab olishlar tarixi
get /movies/random Kinolar - - Tasodifiy kino
get /movies/recent-comments Izohlar - - So'nggi izohlar
put /movies/{id}/list/{list} Ro'yxatlar user - Keyinroq (later) yoki ko'rdim (watched)
delete /movies/{id}/list/{list} Ro'yxatlar user - Ro'yxatdan olib tashlash
get /me/later Ro'yxatlar user - Keyinroq ko'riladiganlar
get /me/watched Ro'yxatlar user - Ko'rilganlar
get /requests/mine Buyurtmalar user - Mening buyurtmalarim
post /requests Buyurtmalar user {title,note} Kino buyurtma qilish
get /admin/requests Buyurtmalar admin - Barcha buyurtmalar
patch /admin/requests/{id} Buyurtmalar admin {status} Buyurtma holati
get /collections To'plamlar - - To'plamlar
get /collections/{slug} To'plamlar - - To'plam kinolari
post /admin/collections To'plamlar admin {uz,ru,en} To'plam yaratish
put /admin/collections/{id}/movies/{movieId} To'plamlar admin - Kino qo'shish
delete /admin/collections/{id}/movies/{movieId} To'plamlar admin - Kinoni olib tashlash
delete /admin/collections/{id} To'plamlar admin - To'plamni o'chirish
post /auth/telegram/start Auth - - Telegram orqali kirishni boshlash
post /auth/telegram/check Auth - {code} Tasdiqlanganini tekshirish
post /admin/announcements Admin admin {title,body} E'lon yuborish
`;

const paths = {};
for (const line of ENDPOINTS.trim().split('\n')) {
  const [method, path, tag, auth, input, ...summary] = line.split(' ');
  const op = { tags: [tag], summary: summary.join(' '), responses: { 200: { description: 'Muvaffaqiyatli' }, 400: { description: 'Noto\'g\'ri ma\'lumot' } } };
  if (auth !== '-') op.security = [{ bearer: [] }];
  op.parameters = [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({ in: 'path', name: m[1], required: true, schema: { type: 'string' } }));
  if (input.startsWith('?')) op.parameters.push(...input.slice(1).split(',').map((name) => ({ in: 'query', name, schema: { type: 'string' } })));
  if (input.startsWith('{')) {
    const properties = Object.fromEntries(input.slice(1, -1).split(',').map((k) => [k, {}]));
    op.requestBody = { content: { 'application/json': { schema: { type: 'object', properties } } } };
  }
  if (input === 'file') op.requestBody = { content: { 'multipart/form-data': { schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } } } };
  (paths[path] ??= {})[method] = op;
}

export const openapi = {
  openapi: '3.0.3',
  info: { title: 'Parda API', version: '1.0.0', description: 'Kino platformasi REST API. Himoyalangan so\'rovlar uchun /auth/login javobidagi accessToken ni "Authorize" ga kiriting.' },
  servers: [{ url: '/api' }],
  components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
  paths,
};
