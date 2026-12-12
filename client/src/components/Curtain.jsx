// Kirish pardasi (index.html ichida turadi). Interfeys tayyor bo'lsa darrov ochiladi,
// tayyor bo'lmasa ham CSS uni 1,2 soniyada o'zi ochadi (sayt 2 soniyadan ko'p yopiq turmaydi).
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

const AUTO_OPEN = 1200; // index.html dagi animation-delay bilan bir xil

export default function Curtain() {
  const client = useQueryClient();

  useEffect(() => {
    const curtain = document.getElementById('curtain');
    if (!curtain) return undefined;
    const open = () => {
      // CSS o'zi ocha boshlagan bo'lsa, animatsiyani qaytadan boshlamaymiz
      const running = curtain.querySelector('i')?.getAnimations?.()[0];
      if (!(running?.currentTime > AUTO_OPEN)) curtain.classList.add('open');
      setTimeout(() => curtain.remove(), 800);
    };
    const timer = setInterval(() => {
      const main = document.querySelector('main');
      const ready = main?.firstElementChild && !main.querySelector('.spinner, .skeleton') && client.isFetching() === 0;
      if (ready || performance.now() > AUTO_OPEN) {
        clearInterval(timer);
        open();
      }
    }, 80);
    return () => clearInterval(timer);
  }, [client]);

  return null;
}
