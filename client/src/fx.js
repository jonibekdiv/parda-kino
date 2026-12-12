/** Sevimliga qo'shilganda yurak atrofida uchqunlar (faqat qo'shishda, olib tashlashda emas) */
export function burst(event) {
  const button = event.currentTarget;
  if (button.getAttribute('aria-pressed') === 'true') return;
  button.classList.remove('burst');
  void button.offsetWidth; // animatsiya qaytadan boshlanishi uchun
  button.classList.add('burst');
}
