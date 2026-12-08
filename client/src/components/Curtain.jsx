// Kirish pardasi (index.html ichida turadi): interfeys to'liq tayyor bo'lgach ochiladi
import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth.jsx';

const MAX_WAIT = 10000; // sekin internetda ham parda abadiy yopiq qolmaydi
const MIN_WAIT = 900;

// faqat haqiqatan ko'rinayotgan rasmlar: yon tomonga surilgan "lazy" rasmlar yuklanmaydi, ularni kutmaymiz
const inViewport = (el) => {
  const box = el.getBoundingClientRect();
  return box.top < window.innerHeight && box.bottom > 0 && box.left < window.innerWidth && box.right > 0;
};

export default function Curtain() {
  const { user } = useAuth();
  const client = useQueryClient();
  const userRef = useRef(user);
  userRef.current = user;

  useEffect(() => {
    const curtain = document.getElementById('curtain');
    if (!curtain) return undefined;
    const started = performance.now();
    let fontsReady = false;
    let calm = 0;
    let art = null;
    document.fonts.ready.then(() => { fontsReady = true; });

    const isReady = () => {
      if (!fontsReady || userRef.current === undefined || client.isFetching() > 0) return false;
      const main = document.querySelector('main');
      if (!main?.firstElementChild || main.querySelector('.spinner, .skeleton')) return false;
      // bosh bannerning fon rasmi
      const url = main.querySelector('[data-art]')?.dataset.art;
      if (url && art?.dataset.url !== url) {
        art = new Image();
        art.dataset.url = url;
        art.src = url;
      }
      if (url && !art.complete) return false;
      return [...main.querySelectorAll('img')].filter(inViewport).every((img) => img.complete);
    };

    const timer = setInterval(() => {
      const waited = performance.now() - started;
      calm = isReady() ? calm + 1 : 0;
      if ((calm >= 2 && waited >= MIN_WAIT) || waited > MAX_WAIT) {
        clearInterval(timer);
        curtain.classList.add('open');
        document.documentElement.classList.add('ready');
        setTimeout(() => curtain.remove(), 1600);
      }
    }, 120);
    return () => clearInterval(timer);
  }, [client]);

  return null;
}
