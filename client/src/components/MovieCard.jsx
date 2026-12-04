import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useUi } from '../ui.jsx';

export function Poster({ movie, eager }) {
  const [failed, setFailed] = useState(false);
  if (!movie.posterUrl || failed) return <div className="poster placeholder"><span>{movie.title}</span></div>;
  return <img className="poster" src={movie.posterUrl} alt={movie.title} loading={eager ? 'eager' : 'lazy'} decoding="async" width="500" height="750" onError={() => setFailed(true)} />;
}

export default function MovieCard({ movie, note }) {
  const { genreName } = useUi();
  const rating = movie.ratingAvg || movie.imdbRating;
  const progress = movie.duration ? Math.min(100, (movie.position / movie.duration) * 100) : 0;
  return (
    <Link to={`/movies/${movie.slug}`} className="card">
      <div className="card-art">
        <Poster movie={movie} />
        {rating ? <span className="card-rating">★ {rating.toFixed(1)}</span> : null}
        {progress > 0 && <span className="progress"><i style={{ width: `${progress}%` }} /></span>}
      </div>
      <h3>{movie.title}</h3>
      <p>{note ?? `${movie.year}, ${movie.genres.slice(0, 2).map(genreName).join(', ')}`}</p>
    </Link>
  );
}

export const Row = ({ title, items, more, moreLabel }) => (items?.length ? (
  <section className="section">
    <div className="section-head"><h2>{title}</h2>{more && <Link to={more}>{moreLabel}</Link>}</div>
    <div className="row">{items.map((m) => <MovieCard key={m.id} movie={m} />)}</div>
  </section>
) : null);
