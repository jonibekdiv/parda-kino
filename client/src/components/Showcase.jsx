// Bosh sahifa bo'laklari: aylana "hikoyalar", TOP 10, to'plamlar va so'nggi izohlar
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Film } from 'lucide-react';
import { get, thumb } from '../api.js';
import { useUi } from '../ui.jsx';
import { Poster } from './MovieCard.jsx';

export function Stories({ movies }) {
  const { t } = useUi();
  return (
    <nav className="stories" aria-label={t('home.added')}>
      {movies.map((m) => (
        <Link key={m.id} to={`/movies/${m.slug}`}>
          <span className="story-ring"><Poster movie={m} /></span>
          <small>{m.title}</small>
        </Link>
      ))}
    </nav>
  );
}

export function Top10({ movies }) {
  const { t } = useUi();
  if (!movies?.length) return null;
  return (
    <section className="section">
      <h2>{t('home.top')}</h2>
      <ol className="top10">
        {movies.map((m, i) => (
          <li key={m.id}>
            <Link to={`/movies/${m.slug}`}>
              <span className="top-number" aria-hidden="true">{i + 1}</span>
              <Poster movie={m} />
              <span className="sr-only">{m.title}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function CollectionCards({ items }) {
  const { genreName } = useUi();
  return (
    <div className="collections">
      {items.map((c) => (
        <Link key={c.id} to={`/collections/${c.slug}`} className="collection">
          <span className="fan" aria-hidden="true">{c.posters.slice(0, 3).map((src) => <img key={src} src={thumb(src, 250)} alt="" loading="lazy" />)}</span>
          <b>{genreName(c)}</b>
          <small><Film size={14} /> {c.count}</small>
        </Link>
      ))}
    </div>
  );
}

export function Collections() {
  const { t } = useUi();
  const query = useQuery({ queryKey: ['collections'], queryFn: () => get('/collections') });
  const items = query.data?.items.filter((c) => c.count) ?? [];
  if (!items.length) return null;
  return (
    <section className="section">
      <div className="section-head"><h2>{t('nav.collections')}</h2><Link to="/collections">{t('seeAll')} <ChevronRight size={15} /></Link></div>
      <CollectionCards items={items} />
    </section>
  );
}

export function RecentComments() {
  const { t, date } = useUi();
  const query = useQuery({ queryKey: ['recent-comments'], queryFn: () => get('/movies/recent-comments') });
  if (!query.data?.items.length) return null;
  return (
    <section className="section">
      <h2>{t('home.discussed')}</h2>
      <ul className="talk">
        {query.data.items.map((c) => (
          <li key={c.id}>
            <Link to={`/movies/${c.slug}`}>
              <span className="avatar">{c.avatarUrl ? <img src={c.avatarUrl} alt="" loading="lazy" /> : c.author[0]}</span>
              <span><b>{c.author}</b> <small>{date(c.createdAt)}</small><p>{c.body}</p><em>{c.title}</em></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
