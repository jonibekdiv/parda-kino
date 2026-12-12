import { Fragment, useEffect, useState } from 'react';
import { Stories, Top10, Collections, RecentComments } from '../components/Showcase.jsx';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Heart, Play, Share2, Star } from 'lucide-react';
import { api, get } from '../api.js';
import { burst } from '../fx.js';
import HeroPreview from '../components/HeroPreview.jsx';
import { ContinueRow, GenreCards } from '../components/Extras.jsx';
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
  const { t, genreName, description, errorText } = useUi();
  const { user } = useAuth();
  const navigate = useNavigate();
  const client = useQueryClient();
  const favorites = useQuery({ queryKey: ['me', 'favorites'], queryFn: () => get('/me/favorites'), enabled: !!user });
  const [copied, setCopied] = useState(false);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const hero = movies[index % movies.length];
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => {
    if (paused || movies.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % movies.length), previewing ? 15000 : 7000);
    return () => clearTimeout(timer);
  }, [index, paused, previewing, movies.length]);

  const art = hero.backdropUrl ? encodeURI(hero.backdropUrl) : '';
  const rating = hero.ratingAvg || hero.imdbRating;
  const saved = !!favorites.data?.items.some((m) => m.id === hero.id);
  const step = (direction) => setIndex((i) => (i + direction + movies.length) % movies.length);
  const toggleFavorite = async () => {
    if (!user) return navigate('/login');
    try {
      await api[saved ? 'delete' : 'put'](`/movies/${hero.id}/favorite`);
      return await client.invalidateQueries({ queryKey: ['me', 'favorites'] });
    } catch (e) {
      return window.alert(errorText(e));
    }
  };
  const share = async () => {
    const url = `${window.location.origin}/movies/${hero.slug}`;
    try {
      if (navigator.share) return await navigator.share({ title: hero.title, url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      return setTimeout(() => setCopied(false), 2000);
    } catch {
      return null; // foydalanuvchi bekor qildi
    }
  };
  return (
    <section className="hero" data-art={art} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div key={`art-${hero.id}`} className="hero-art" style={{ backgroundImage: art ? `url("${art}")` : 'none' }} aria-hidden="true" />
      <HeroPreview key={`video-${hero.id}`} slug={hero.slug} onPlaying={setPreviewing} />
      <div key={hero.id} className="hero-text">
        <h1>{hero.title}</h1>
        <p className="hero-meta">
          {rating ? <b><Star size={13} fill="currentColor" /> {rating.toFixed(1)}</b> : null}
          <span>{hero.year}</span>
          {hero.durationMin ? <span>{hero.durationMin} {t('m.min')}</span> : null}
          <span>{hero.genres.map(genreName).join(', ')}</span>
        </p>
        <p className="hero-lead">{description(hero)}</p>
        <div className="hero-actions">
          <Link className="btn primary" to={`/movies/${hero.slug}#watch`}><Play size={17} fill="currentColor" /> {t('home.watch')}</Link>
          <Link className="btn glass" to={`/movies/${hero.slug}`}>{t('home.details')}</Link>
          <button className="btn glass icon fav" onClick={(e) => { if (user) burst(e); toggleFavorite(); }} aria-pressed={saved} aria-label={t(saved ? 'm.removeFav' : 'm.addFav')} title={t(saved ? 'm.removeFav' : 'm.addFav')}><Heart size={19} fill={saved ? 'currentColor' : 'none'} /></button>
          <button className="btn glass icon" onClick={share} aria-label={t('share')} title={t('share')}><Share2 size={19} /></button>
          {copied && <span role="status">{t('copied')}</span>}
        </div>
      </div>
      {movies.length > 1 && (
        <div className="hero-arrows">
          <button onClick={() => step(-1)} aria-label={t('prev')}><ChevronLeft size={22} /></button>
          <button onClick={() => step(1)} aria-label={t('next')}><ChevronRight size={22} /></button>
        </div>
      )}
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
  const { t } = useUi();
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
            {data.added.length ? <Hero movies={(data.recommended.length ? data.recommended : data.added).slice(0, 6)} /> : <Empty text={t('u.empty')} />}
            <div className="page">
              <Stories movies={data.added} />
              <form className="searchbar" role="search" onSubmit={(e) => { e.preventDefault(); navigate(`/movies?q=${encodeURIComponent(q)}`); }}>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} maxLength={100} />
                <button className="btn primary">{t('find')}</button>
              </form>
              <GenreCards genres={filters.data?.genres} movies={Object.values(data).flat()} />
              {user && <ContinueRow title={t('home.continue')} items={resume.data?.items} />}
              {SECTIONS.map(([key, params], i) => (
                <Fragment key={key}>
                  <Row title={t(`home.${key}`)} items={data[key]} more={`/movies?${params}`} moreLabel={t('seeAll')} />
                  {i === 0 && <Top10 movies={data.top} />}
                  {i === 3 && <Collections />}
                </Fragment>
              ))}
              <RecentComments />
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
