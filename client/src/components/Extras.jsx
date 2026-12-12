// Bosh sahifa bezaklari: rasmli janr kartochkalari va "davom ettirish" qatori
import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import { thumb } from '../api.js';
import { useUi } from '../ui.jsx';

/** Har bir janrga shu janrdagi kinoning rasmi; iloji boricha takrorlanmaydi */
export function GenreCards({ genres, movies }) {
  const { t, genreName } = useUi();
  const used = new Set();
  const cards = (genres ?? []).filter((g) => g.count).map((genre) => {
    const matches = movies.filter((m) => m.genres.some((x) => x.id === genre.id) && (m.backdropUrl || m.posterUrl));
    const movie = matches.find((m) => !used.has(m.id)) ?? matches[0];
    if (movie) used.add(movie.id);
    return { genre, art: movie && (movie.posterUrl ? thumb(movie.posterUrl) : movie.backdropUrl) };
  });
  return (
    <nav className="genre-cards" aria-label={t('home.genres')}>
      {cards.map(({ genre, art }) => (
        <Link key={genre.id} to={`/movies?genre=${genre.slug}`}>
          {art && <img src={art} alt="" loading="lazy" />}
          <span><b>{genreName(genre)}</b><small>{genre.count}</small></span>
        </Link>
      ))}
    </nav>
  );
}

export function ContinueRow({ title, items }) {
  const { t } = useUi();
  if (!items?.length) return null;
  return (
    <section className="section">
      <div className="section-head"><h2>{title}</h2></div>
      <div className="continue">
        {items.map((m) => {
          const art = m.backdropUrl || (m.posterUrl && thumb(m.posterUrl));
          const left = Math.max(1, Math.ceil((m.duration - m.position) / 60));
          return (
            <Link key={m.id} to={`/movies/${m.slug}#watch`}>
              <span className="continue-art">
                {art && <img src={art} alt="" loading="lazy" />}
                <i className="continue-play"><Play size={22} fill="currentColor" /></i>
                <span className="progress"><i style={{ width: `${Math.min(100, (m.position / m.duration) * 100)}%` }} /></span>
              </span>
              <b>{m.title}</b>
              <small>{left} {t('m.min')} {t('home.left')}</small>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
