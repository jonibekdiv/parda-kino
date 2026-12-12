import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, Eye, Heart, Play, Send, Share2, Star } from 'lucide-react';
import { api, get } from '../api.js';
import { burst } from '../fx.js';
import { useAuth } from '../auth.jsx';
import { useUi, useSeo } from '../ui.jsx';
import Player from '../components/Player.jsx';
import Comments from '../components/Comments.jsx';
import { Poster, Row } from '../components/MovieCard.jsx';
import { Loading, ErrorState } from '../components/States.jsx';
import NotFound from './NotFound.jsx';

const youtubeId = (url) => url?.match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/)?.[1];

export default function Movie() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { t, genreName, description, errorText } = useUi();
  const navigate = useNavigate();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['movie', slug, user?.id ?? 0], queryFn: () => get(`/movies/${slug}`), enabled: user !== undefined, staleTime: 0 });
  const movie = query.data;
  useSeo(movie && `${movie.title} (${movie.year})`, movie && description(movie));

  const act = useMutation({
    mutationFn: (request) => request(),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['movie', slug] });
      client.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (e) => window.alert(errorText(e)),
  });

  // bosh sahifadagi "Ko'rish" tugmasi to'g'ridan-to'g'ri playerga olib keladi
  useEffect(() => {
    if (movie?.id && window.location.hash === '#watch') document.getElementById('watch')?.scrollIntoView();
  }, [movie?.id]);

  const [adult, setAdult] = useState(() => sessionStorage.getItem('adult') === '1');
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: movie.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch { /* foydalanuvchi bekor qildi */ }
  };

  if (query.isPending) return <Loading />;
  if (query.error?.response?.status === 404) return <NotFound />;
  if (query.isError) return <ErrorState error={query.error} retry={query.refetch} />;

  const needLogin = () => navigate('/login', { state: { from: `/movies/${slug}` } });
  const toggleFavorite = () => (user ? act.mutate(() => api[movie.mine?.favorite ? 'delete' : 'put'](`/movies/${movie.id}/favorite`)) : needLogin());
  const rate = (score) => (user ? act.mutate(() => (movie.mine?.rating === score ? api.delete(`/movies/${movie.id}/rating`) : api.put(`/movies/${movie.id}/rating`, { score }))) : needLogin());
  const trailer = youtubeId(movie.trailerUrl);
  const facts = [
    [t('m.code'), movie.id], [t('m.original'), movie.originalTitle], [t('cat.year'), movie.year], [t('cat.country'), movie.country],
    [t('cat.genre'), movie.genres.map(genreName).join(', ')], [t('m.duration'), movie.durationMin && `${movie.durationMin} ${t('m.min')}`],
    [t('m.director'), movie.director], [t('m.actors'), movie.actors.join(', ')], [t('language'), movie.languages.map((l) => t(`lang.${l}`)).join(', ')],
    ['IMDb', movie.imdbRating], [t('m.rating'), movie.ratingCount ? `${movie.ratingAvg.toFixed(1)} / 10 (${movie.ratingCount})` : '—'], [t('m.views'), movie.views],
  ];

  return (
    <article className="page movie">
      {movie.backdropUrl && <div className="movie-backdrop" style={{ backgroundImage: `url("${encodeURI(movie.backdropUrl)}")` }} aria-hidden="true" />}
      {movie.posterUrl && <div className="movie-glow" style={{ backgroundImage: `url("${encodeURI(decodeURI(movie.posterUrl))}")` }} aria-hidden="true" />}
      <div className="movie-top">
        <Poster movie={movie} eager />
        <div>
          <h1>{movie.title}</h1>
          <div className="score-row">
            {movie.ageRating > 0 && <span className={movie.ageRating >= 18 ? 'pill adult' : 'pill'}>{movie.ageRating}+</span>}
            {movie.ratingCount > 0 && <span className="score"><b><Star size={16} fill="currentColor" /> {movie.ratingAvg.toFixed(1)}</b><small>{movie.ratingCount} {t('m.yourRating').toLowerCase()}</small></span>}
            {movie.imdbRating && <span className="score"><b>{movie.imdbRating}</b><small>IMDb</small></span>}
            <span className="score"><b><Eye size={17} /> {movie.views}</b><small>{t('m.views')}</small></span>
            {movie.genres.map((g) => <Link key={g.id} className="pill" to={`/movies?genre=${g.slug}`}>{genreName(g)}</Link>)}
          </div>
          <p className="lead">{description(movie)}</p>
          <dl className="facts">{facts.filter(([, v]) => v || v === 0).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <div className="actions">
            {movie.sources.length > 0 && <a className="btn primary" href="#watch"><Play size={17} fill="currentColor" /> {t('home.watch')}</a>}
            {movie.telegramUrl
              ? <a className="btn telegram" href={movie.telegramUrl} target="_blank" rel="noreferrer"><Send size={17} /> {t('m.telegram')}</a>
              : <button className="btn" disabled title={t('m.noTelegram')}><Send size={17} /> {t('m.telegram')}</button>}
            <button className="btn fav" onClick={(e) => { if (user) burst(e); toggleFavorite(); }} disabled={act.isPending} aria-pressed={!!movie.mine?.favorite}>
              <Heart size={17} fill={movie.mine?.favorite ? 'currentColor' : 'none'} /> {t(movie.mine?.favorite ? 'm.removeFav' : 'm.addFav')} <span className="badge">{movie.favoritesCount}</span>
            </button>
            {[['later', <Clock key="i" size={17} />], ['watched', <Check key="i" size={17} />]].map(([list, icon]) => (
              <button key={list} className={movie.mine?.[list] ? 'btn chosen' : 'btn'} disabled={act.isPending} aria-pressed={!!movie.mine?.[list]}
                onClick={() => (user ? act.mutate(() => api[movie.mine?.[list] ? 'delete' : 'put'](`/movies/${movie.id}/list/${list}`)) : needLogin())}>
                {icon} {t(`m.${list}`)}
              </button>
            ))}
            <button className="btn" onClick={share}><Share2 size={17} /> {t(copied ? 'copied' : 'share')}</button>
          </div>
          {!movie.telegramUrl && <p className="muted">{t('m.noTelegram')}</p>}
          <fieldset className="stars" disabled={act.isPending}>
            <legend>{t('m.yourRating')}</legend>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button key={n} type="button" className={movie.mine?.rating >= n ? 'on' : ''} style={{ '--i': n }} aria-pressed={movie.mine?.rating === n} onClick={() => rate(n)}>{n}</button>)}
          </fieldset>
          {user && !user.emailVerified && <p className="muted">{t('a.verifyNeeded')}</p>}
        </div>
      </div>

      <section className="section" id="watch">
        {movie.ageRating >= 18 && !adult ? (
          <div className="age-gate">
            <b>18+</b>
            <p>{t('m.adult')}</p>
            <button className="btn primary" onClick={() => { sessionStorage.setItem('adult', '1'); setAdult(true); }}>{t('m.adultOk')}</button>
          </div>
        ) : movie.sources.length ? <Player key={movie.id} movie={movie} /> : <p className="state">{t('m.noVideo')}</p>}
        {movie.licenseNote && <p className="muted"><small>{movie.licenseNote}</small></p>}
      </section>

      {movie.trailerUrl && (
        <section className="section">
          <h2>{t('m.trailer')}</h2>
          {trailer
            ? <iframe className="trailer" src={`https://www.youtube-nocookie.com/embed/${trailer}`} title={`${movie.title} - ${t('m.trailer')}`} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
            : <video className="trailer" src={movie.trailerUrl} controls preload="none" />}
        </section>
      )}

      <Row title={t('m.similar')} items={movie.similar} />
      <Comments key={movie.id} movieId={movie.id} />
    </article>
  );
}
