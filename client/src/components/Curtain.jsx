// Kirish pardasi (index.html ichida turadi): 2 soniya yopiq turadi, keyin ochiladi.
// Ochilish vaqti CSS'da boshqariladi; bu yerda faqat sahifaga "ready" belgisi qo'yiladi
// (bosh banner matni animatsiyasi parda ochilganda boshlanishi uchun) va parda olib tashlanadi.
import { useEffect } from 'react';

const CLOSED_MS = 2000; // index.html dagi animation-delay bilan bir xil

export default function Curtain() {
  useEffect(() => {
    const curtain = document.getElementById('curtain');
    const ready = () => document.documentElement.classList.add('ready');
    // harakat kamaytirilgan rejimda animatsiya yo'q: darrov tayyor
    const animation = curtain?.querySelector('i')?.getAnimations?.()[0];
    if (!animation) {
      curtain?.remove();
      ready();
      return undefined;
    }
    const timer = setInterval(() => {
      if (animation.playState !== 'finished' && !(animation.currentTime >= CLOSED_MS)) return;
      clearInterval(timer);
      ready();
      setTimeout(() => curtain.remove(), 1000);
    }, 80);
    return () => clearInterval(timer);
  }, []);

  return null;
}
