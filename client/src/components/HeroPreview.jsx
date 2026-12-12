// Banner fonida kinoning ovozsiz lavhasi. Faqat katta ekran va tez internetda, rasm ko'ringandan keyin yuklanadi.
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Pause, Play } from 'lucide-react';
import { get } from '../api.js';
import { useUi } from '../ui.jsx';

const DELAY = 3500; // parda ochilib, sahifa o'qilgach
const START_AT = 45; // boshidagi titrlarni o'tkazib yuboramiz
const KEY = 'preview-off';

function allowed() {
  const connection = navigator.connection;
  return window.matchMedia('(min-width: 861px) and (hover: hover)').matches
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    && !connection?.saveData && !['slow-2g', '2g'].includes(connection?.effectiveType);
}

/** onPlaying: lavha ketayotganda banner slaydi sekinroq almashadi */
export default function HeroPreview({ slug, onPlaying }) {
  const { t } = useUi();
  const video = useRef(null);
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState(false);
  const [off, setOff] = useState(() => localStorage.getItem(KEY) === '1');
  const [capable] = useState(allowed);

  useEffect(() => {
    if (!capable || off) return undefined;
    const timer = setTimeout(() => setReady(true), DELAY);
    return () => clearTimeout(timer);
  }, [capable, off]);

  const movie = useQuery({ queryKey: ['movie', slug], queryFn: () => get(`/movies/${slug}`), enabled: ready && !off });
  // eng past sifat; Telegram orqali uzatiladigan fayllar fon uchun og'ir
  const source = [...(movie.data?.sources ?? [])].filter((s) => s.url.startsWith('http')).sort((a, b) => parseInt(a.quality, 10) - parseInt(b.quality, 10))[0];

  // banner ko'rinmay qolsa to'xtaydi
  useEffect(() => {
    const element = video.current;
    if (!element) return undefined;
    const observer = new IntersectionObserver(([entry]) => (entry.isIntersecting ? element.play().catch(() => {}) : element.pause()), { threshold: 0.3 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [source?.url, off]);

  useEffect(() => () => onPlaying(false), []);

  if (!capable) return null;
  const toggle = () => {
    localStorage.setItem(KEY, off ? '0' : '1');
    setOff(!off);
    setShown(false);
    onPlaying(false);
  };

  return (
    <>
      {ready && !off && source && (
        <video
          ref={video} className={shown ? 'hero-video on' : 'hero-video'} src={`${source.url}#t=${START_AT}`} muted autoPlay loop playsInline preload="auto" aria-hidden="true" tabIndex={-1}
          onPlaying={() => { setShown(true); onPlaying(true); }}
        />
      )}
      <button type="button" className="hero-video-toggle" onClick={toggle} aria-pressed={off} aria-label={t('home.preview')} title={t('home.preview')}>
        {off ? <Play size={16} /> : <Pause size={16} />}
      </button>
    </>
  );
}
