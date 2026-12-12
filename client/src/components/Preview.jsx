// Karta ustida kursor tursa chiqadigan katta oynacha (faqat sichqonchali katta ekranda)
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, Play, Star } from 'lucide-react';
import { api, get, thumb } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useUi } from '../ui.jsx';
import { burst } from '../fx.js';

const WIDTH = 320;

export default function Preview({ movie, rect, onPointerEnter, onPointerLeave }) {
  const { t, genreName, description, errorText } = useUi();
  const { user } = useAuth();
  const navigate = useNavigate();
  const client = useQueryClient();
  const favorites = useQuery({ queryKey: ['me', 'favorites'], queryFn: () => get('/me/favorites'), enabled: !!user });
  const saved = !!favorites.data?.items.some((m) => m.id === movie.id);
  const rating = movie.ratingAvg || movie.imdbRating;
  const art = movie.backdropUrl || (movie.posterUrl && thumb(movie.posterUrl));
  // karta markazida, ekrandan chiqib ketmaydi
  const left = Math.max(12, Math.min(rect.left + rect.width / 2 - WIDTH / 2, window.innerWidth - WIDTH - 24));
  const top = Math.max(76, Math.min(rect.top - 20, window.innerHeight - 390));

  const toggle = async (event) => {
    if (!user) return navigate('/login');
    burst(event);
    try {
      await api[saved ? 'delete' : 'put'](`/movies/${movie.id}/favorite`);
      return await client.invalidateQueries({ queryKey: ['me', 'favorites'] });
    } catch (e) {
      return window.alert(errorText(e));
    }
  };

  return createPortal(
    <div className="preview" style={{ left, top, width: WIDTH }} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
      <Link to={`/movies/${movie.slug}`} className="preview-art">{art && <img src={art} alt="" />}</Link>
      <div className="preview-body">
        <b>{movie.title}</b>
        <p className="preview-meta">
          {rating ? <span className="gold"><Star size={13} fill="currentColor" /> {rating.toFixed(1)}</span> : null}
          <span>{movie.year}</span>
          {movie.durationMin ? <span>{movie.durationMin} {t('m.min')}</span> : null}
          {movie.ageRating > 0 && <span>{movie.ageRating}+</span>}
        </p>
        <p className="preview-genres">{movie.genres.map(genreName).join(', ')}</p>
        <p className="preview-text">{description(movie)}</p>
        <div className="preview-actions">
          <Link className="btn primary" to={`/movies/${movie.slug}#watch`}><Play size={16} fill="currentColor" /> {t('home.watch')}</Link>
          <button type="button" className="btn icon fav" onClick={toggle} aria-pressed={saved} aria-label={t(saved ? 'm.removeFav' : 'm.addFav')} title={t(saved ? 'm.removeFav' : 'm.addFav')}><Heart size={18} fill={saved ? 'currentColor' : 'none'} /></button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
