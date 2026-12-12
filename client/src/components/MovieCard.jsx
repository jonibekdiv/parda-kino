import { useEffect, useRef, useState } from 'react';
import Preview from './Preview.jsx';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUi } from '../ui.jsx';
import { thumb } from '../api.js';

export function Poster({ movie, eager }) {
  const [failed, setFailed] = useState(false);
  if (!movie.posterUrl || failed) return <div className="poster placeholder"><span>{movie.title}</span></div>;
  return <img className="poster" src={thumb(movie.posterUrl, eager ? 500 : 330)} alt={movie.title} loading={eager ? 'eager' : 'lazy'} decoding="async" width="500" height="750" onError={() => setFailed(true)} />;
}

const NEW_DAYS = 7;

export default function MovieCard({ movie, note }) {
  const { genreName, t } = useUi();
  const isNew = Date.now() - new Date(movie.createdAt).getTime() < NEW_DAYS * 86400000;
  const rating = movie.ratingAvg || movie.imdbRating;
  const progress = movie.duration ? Math.min(100, (movie.position / movie.duration) * 100) : 0;
  // kursor biroz tursa katta oynacha ochiladi; oynachaga o'tishga ulgurish uchun yopilish kechiktiriladi
  const [rect, setRect] = useState(null);
  const timer = useRef(0);
  const enter = (e) => {
    if (e.pointerType !== 'mouse' || !window.matchMedia('(min-width: 861px)').matches) return;
    const target = e.currentTarget;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setRect(target.getBoundingClientRect()), 650);
  };
  const leave = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setRect(null), 180);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!rect) return undefined;
    const close = () => setRect(null);
    window.addEventListener('scroll', close, { passive: true, capture: true });
    return () => window.removeEventListener('scroll', close, { capture: true });
  }, [rect]);
  return (
    <>
    <Link to={`/movies/${movie.slug}`} className="card" onPointerEnter={enter} onPointerLeave={leave} onClick={leave}>
      <div className="card-art">
        <Poster movie={movie} />
        {isNew && <span className="card-badge">{t('badge.new')}</span>}
        {movie.ageRating > 0 && <span className={movie.ageRating >= 18 ? 'age adult' : 'age'}>{movie.ageRating}+</span>}
        {rating ? <span className="card-rating"><Star size={13} fill="currentColor" /> {rating.toFixed(1)}</span> : null}
        {progress > 0 && <span className="progress"><i style={{ width: `${progress}%` }} /></span>}
      </div>
      <h3>{movie.title}</h3>
      <p>{note ?? `${movie.year}, ${movie.genres.slice(0, 2).map(genreName).join(', ')}`}</p>
    </Link>
    {rect && <Preview movie={movie} rect={rect} onPointerEnter={() => clearTimeout(timer.current)} onPointerLeave={leave} />}
    </>
  );
}

export function Row({ title, items, more, moreLabel }) {
  const { t } = useUi();
  const track = useRef(null);
  if (!items?.length) return null;
  const scroll = (direction) => track.current.scrollBy({ left: direction * track.current.clientWidth * 0.85, behavior: 'smooth' });
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        <div className="row-tools">
          {more && <Link to={more}>{moreLabel} <ChevronRight size={15} /></Link>}
          <button type="button" onClick={() => scroll(-1)} aria-label={t('prev')}><ChevronLeft size={19} /></button>
          <button type="button" onClick={() => scroll(1)} aria-label={t('next')}><ChevronRight size={19} /></button>
        </div>
      </div>
      <div className="row" ref={track}>{items.map((m) => <MovieCard key={m.id} movie={m} />)}</div>
    </section>
  );
}
