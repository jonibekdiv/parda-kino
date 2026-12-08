import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { get } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useUi, useSeo } from '../ui.jsx';
import { Row } from '../components/MovieCard.jsx';
import { Query, Empty } from '../components/States.jsx';

const SECTIONS = [
  ['trending', 'sort=trending'], ['newest', 'sort=newest'], ['popular', 'sort=popular'], ['mostViewed', 'sort=views'],
  ['recommended', 'recommended=true'], ['uzbek', 'language=uz'], ['russian', 'language=ru'], ['translated', 'translated=true'], ['added', 'sort=added'],
];

// Bosh banner: tavsiya etilgan kinolar navbat bilan almashadi
function Hero({ movies }) {
  const { t, genreName, description } = useUi();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const hero = movies[index % movies.length];

  useEffect(() => {
    if (paused || movies.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % movies.length), 7000);
    return () => clearTimeout(timer);
  }, [index, paused, movies.length]);

  const art = hero.backdropUrl ? encodeURI(hero.backdropUrl) : '';
  return (
    <section className="hero" data-art={art} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div key={`art-${hero.id}`} className="hero-art" style={{ backgroundImage: art ? `url("${art}")` : 'none' }} aria-hidden="true" />
      <div className="curtain left" aria-hidden="true" />
      <div className="curtain right" aria-hidden="true" />
      <div key={hero.id} className="hero-text">
        <h1>{hero.title}</h1>
        <p className="muted">{hero.year}, {hero.genres.map(genreName).join(', ')}</p>
        <p>{description(hero)}</p>
        <Link className="btn primary" to={`/movies/${hero.slug}`}>▶ {t('home.watch')}</Link>
      </div>
      {movies.length > 1 && (
        <div className="hero-dots">
          {movies.map((m, i) => <button key={m.id} className={i === index % movies.length ? 'on' : ''} aria-label={m.title} aria-current={i === index % movies.length} onClick={() => setIndex(i)} />)}
        </div>
      )}
    </section>
  );
}

export default function Home() {
  const { user } = useAuth();
  const { t, genreName } = useUi();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const home = useQuery({ queryKey: ['home'], queryFn: () => get('/movies/home') });
  const filters = useQuery({ queryKey: ['filters'], queryFn: () => get('/movies/filters') });
  const resume = useQuery({ queryKey: ['me', 'continue'], queryFn: () => get('/me/continue'), enabled: !!user });
  useSeo(t('nav.home'), t('home.aboutText'));

  return (
    <Query query={home} cards={12}>
      {(data) => (
          <>
            {data.added.length ? <Hero movies={data.recommended.length ? data.recommended : data.added.slice(0, 5)} /> : <Empty text={t('u.empty')} />}
            <div className="page">
              <form className="searchbar" role="search" onSubmit={(e) => { e.preventDefault(); navigate(`/movies?q=${encodeURIComponent(q)}`); }}>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} maxLength={100} />
                <button className="btn primary">{t('find')}</button>
              </form>
              <nav className="chips" aria-label={t('home.genres')}>
                {filters.data?.genres.filter((g) => g.count).map((g) => <Link key={g.id} to={`/movies?genre=${g.slug}`}>{genreName(g)} <small>{g.count}</small></Link>)}
              </nav>
              {user && <Row title={t('home.continue')} items={resume.data?.items} />}
              {SECTIONS.map(([key, params]) => <Row key={key} title={t(`home.${key}`)} items={data[key]} more={`/movies?${params}`} moreLabel={t('seeAll')} />)}
              <section className="section about-block">
                <h2>{t('about.title')}</h2>
                <p>{t('home.aboutText')}</p>
                <Link to="/about">{t('nav.about')}</Link>
              </section>
            </div>
          </>
      )}
    </Query>
  );
}
