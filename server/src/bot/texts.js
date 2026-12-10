// Bot matnlari uch tilda: [o'zbekcha, русский, English]
export const LANGS = ['uz', 'ru', 'en'];

const T = {
  'btn.search': ['🔎 Qidirish', '🔎 Поиск', '🔎 Search'],
  'btn.random': ['🎲 Tasodifiy', '🎲 Случайный', '🎲 Random'],
  'btn.popular': ['🔥 Mashhur', '🔥 Популярные', '🔥 Popular'],
  'btn.latest': ['🆕 Yangi', '🆕 Новинки', '🆕 New'],
  'btn.favorites': ['❤️ Sevimlilar', '❤️ Избранное', '❤️ Favorites'],
  'btn.genres': ['🎭 Janrlar', '🎭 Жанры', '🎭 Genres'],
  'btn.request': ['📝 Buyurtma', '📝 Заказать', '📝 Request'],
  'btn.lang': ['🌐 Til', '🌐 Язык', '🌐 Language'],

  welcome: ['🎬 <b>Assalomu alaykum, {name}!</b>\n\nBu <b>Parda</b> kinoteatri.\n\n🔢 Kino <b>kodini</b> yuboring (masalan: <code>2</code>)\n🔎 yoki kino nomini yozing\n\nPastdagi tugmalardan foydalaning 👇', '🎬 <b>Здравствуйте, {name}!</b>\n\nЭто кинотеатр <b>Parda</b>.\n\n🔢 Отправьте <b>код</b> фильма (например: <code>2</code>)\n🔎 или напишите название\n\nПользуйтесь кнопками ниже 👇', '🎬 <b>Hello, {name}!</b>\n\nThis is the <b>Parda</b> cinema.\n\n🔢 Send a movie <b>code</b> (e.g. <code>2</code>)\n🔎 or type a title\n\nUse the buttons below 👇'],
  help: ['<b>Buyruqlar</b>\n/search nom — qidirish\n/genres — janrlar\n/popular — mashhur\n/latest — yangi\n/random — tasodifiy\n/favorites — sevimlilar\n/buyurtma nom — kino so‘rash\n/profile — profil\n/lang — til\n\n🔢 Kod yuborsangiz, kino darhol keladi.', '<b>Команды</b>\n/search название — поиск\n/genres — жанры\n/popular — популярные\n/latest — новинки\n/random — случайный\n/favorites — избранное\n/buyurtma название — заказать фильм\n/profile — профиль\n/lang — язык\n\n🔢 Отправьте код — фильм придёт сразу.', '<b>Commands</b>\n/search title — search\n/genres — genres\n/popular — popular\n/latest — new\n/random — random\n/favorites — favorites\n/buyurtma title — request a film\n/profile — profile\n/lang — language\n\n🔢 Send a code to get the movie instantly.'],
  adminHint: ['\n\n🛠 /admin — boshqaruv paneli', '\n\n🛠 /admin — панель управления', '\n\n🛠 /admin — admin panel'],
  askSearch: ['🔎 Kino nomi yoki kodini yozing:', '🔎 Напишите название или код фильма:', '🔎 Type a title or code:'],
  results: ['🔎 «{q}» bo‘yicha:', '🔎 По запросу «{q}»:', '🔎 Results for “{q}”:'],
  nothing: ['😕 «{q}» topilmadi.\nBuyurtma bersangiz, admin qo‘shib beradi.', '😕 «{q}» не найдено.\nЗакажите — администратор добавит.', '😕 Nothing for “{q}”.\nRequest it and the admin will add it.'],
  empty: ['Hozircha bo‘sh.', 'Пока пусто.', 'Nothing here yet.'],
  popular: ['🔥 <b>Mashhur kinolar</b>', '🔥 <b>Популярные фильмы</b>', '🔥 <b>Popular movies</b>'],
  latest: ['🆕 <b>Yangi qo‘shilganlar</b>', '🆕 <b>Новинки</b>', '🆕 <b>Recently added</b>'],
  favorites: ['❤️ <b>Sevimli kinolaringiz</b>', '❤️ <b>Ваше избранное</b>', '❤️ <b>Your favorites</b>'],
  pickGenre: ['🎭 Janrni tanlang:', '🎭 Выберите жанр:', '🎭 Pick a genre:'],
  genreList: ['🎭 Shu janrdagi kinolar:', '🎭 Фильмы этого жанра:', '🎭 Movies in this genre:'],
  notFound: ['Bu kino topilmadi.', 'Фильм не найден.', 'Movie not found.'],
  code: ['Kod', 'Код', 'Code'],
  min: ['daqiqa', 'мин', 'min'],
  download: ['📥 Yuklab olish', '📥 Скачать', '📥 Download'],
  fav: ['🤍 Sevimli', '🤍 В избранное', '🤍 Favorite'],
  rate: ['⭐ Baholash', '⭐ Оценить', '⭐ Rate'],
  share: ['↗️ Ulashish', '↗️ Поделиться', '↗️ Share'],
  watch: ['🌐 Saytda ko‘rish', '🌐 Смотреть на сайте', '🌐 Watch on site'],
  favAdded: ['❤️ Sevimlilarga qo‘shildi', '❤️ Добавлено в избранное', '❤️ Added to favorites'],
  favRemoved: ['Sevimlilardan olib tashlandi', 'Удалено из избранного', 'Removed from favorites'],
  rated: ['Bahoyingiz: {n}/10', 'Ваша оценка: {n}/10', 'Your rating: {n}/10'],
  subscribe: ['«{title}» ni olish uchun quyidagi kanallarga obuna bo\'ling:\n\n{list}\n\nObuna bo\'lgach "Obunani tekshirish" tugmasini bosing.', 'Чтобы получить «{title}», подпишитесь на каналы:\n\n{list}\n\nПосле подписки нажмите «Проверить».', 'To get “{title}”, subscribe to these channels:\n\n{list}\n\nThen press “Check”.'],
  check: ['✅ Obunani tekshirish', '✅ Проверить', '✅ Check'],
  askRequest: ['📝 Qaysi kinoni xohlaysiz? Shunday yozing:\n<code>/buyurtma Kino nomi</code>', '📝 Какой фильм нужен? Напишите так:\n<code>/buyurtma Название</code>', '📝 Which film? Write:\n<code>/buyurtma Title</code>'],
  requestButton: ['📝 Buyurtma berish', '📝 Заказать фильм', '📝 Request it'],
  requested: ['✅ «{title}» buyurtma qilindi. Javob shu yerga keladi.', '✅ «{title}» заказан. Ответ придёт сюда.', '✅ “{title}” requested. We will reply here.'],
  requestLimit: ['Ko‘rib chiqilmagan buyurtmalaringiz 5 tadan oshmasin.', 'Не больше 5 заявок на рассмотрении.', 'You can have at most 5 pending requests.'],
  requestAdded: ['✅ Buyurtmangiz bajarildi: «{title}» qo‘shildi.', '✅ Ваш заказ выполнен: «{title}» добавлен.', '✅ Your request is done: “{title}” was added.'],
  requestRejected: ['✖️ «{title}» buyurtmasi rad etildi.', '✖️ Заказ «{title}» отклонён.', '✖️ Request “{title}” was declined.'],
  newMovie: ['🍿 <b>Yangi kino qo‘shildi!</b>', '🍿 <b>Новый фильм!</b>', '🍿 <b>New movie!</b>'],
  announcement: ['📣 <b>E’lon</b>', '📣 <b>Объявление</b>', '📣 <b>Announcement</b>'],
  pickLang: ['🌐 Tilni tanlang:', '🌐 Выберите язык:', '🌐 Choose a language:'],
  langSet: ['✅ Til: O‘zbekcha', '✅ Язык: Русский', '✅ Language: English'],
  blocked: ['Hisobingiz bloklangan.', 'Ваш аккаунт заблокирован.', 'Your account is blocked.'],
  profile: ['👤 <b>{name}</b>\n\n❤️ Sevimlilar: {favorites}\n⭐ Baholar: {ratings}\n📥 Yuklab olishlar: {downloads}', '👤 <b>{name}</b>\n\n❤️ Избранное: {favorites}\n⭐ Оценки: {ratings}\n📥 Загрузки: {downloads}', '👤 <b>{name}</b>\n\n❤️ Favorites: {favorites}\n⭐ Ratings: {ratings}\n📥 Downloads: {downloads}'],
};

export const escapeHtml = (value) => String(value).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

/** Matnni tanlangan tilda qaytaradi; {o'zgaruvchi} qiymatlari HTML uchun tozalanadi */
export function t(lang, key, vars = {}) {
  const text = T[key][Math.max(0, LANGS.indexOf(lang))];
  return text.replace(/\{(\w+)\}/g, (_, name) => escapeHtml(vars[name] ?? ''));
}

/** Pastki klaviaturadagi tugma matni qaysi amalga tegishli (istalgan tilda) */
export const buttonAction = (text) => Object.keys(T).find((key) => key.startsWith('btn.') && T[key].includes(text))?.slice(4);
