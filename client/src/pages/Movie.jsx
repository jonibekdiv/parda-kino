import { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, get } from '../api.js';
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
    ['IMDb', movie.imdbRating], [t('m.rating'), movie.ratingCount ? `★ ${movie.ratingAvg.toFixed(1)} / 10 (${movie.ratingCount})` : '—'], [t('m.views'), movie.views],
  ];

  return (
    <article className="page movie">
      <div className="movie-top">
        <Poster movie={movie} eager />
        <div>
          <h1>{movie.title}</h1>
          <p className="lead">{description(movie)}</p>
          <dl className="facts">{facts.filter(([, v]) => v || v === 0).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <div className="actions">
            {movie.sources.length > 0 && <a className="btn primary" href="#watch">▶ {t('home.watch')}</a>}
            {movie.telegramUrl
              ? <a className="btn telegram" href={movie.telegramUrl} target="_blank" rel="noreferrer">✈ {t('m.telegram')}</a>
              : <button className="btn" disabled title={t('m.noTelegram')}>✈ {t('m.telegram')}</button>}
            <button className="btn" onClick={toggleFavorite} disabled={act.isPending} aria-pressed={!!movie.mine?.favorite}>
              {movie.mine?.favorite ? `♥ ${t('m.removeFav')}` : `♡ ${t('m.addFav')}`} <span className="badge">{movie.favoritesCount}</span>
            </button>
          </div>
          {!movie.telegramUrl && <p className="muted">{t('m.noTelegram')}</p>}
          <fieldset className="stars" disabled={act.isPending}>
            <legend>{t('m.yourRating')}</legend>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button key={n} type="button" className={movie.mine?.rating >= n ? 'on' : ''} aria-pressed={movie.mine?.rating === n} onClick={() => rate(n)}>{n}</button>)}
          </fieldset>
          {user && !user.emailVerified && <p className="muted">{t('a.verifyNeeded')}</p>}
        </div>
      </div>

      <section className="section" id="watch">
        {movie.sources.length ? <Player key={movie.id} movie={movie} /> : <p className="state">{t('m.noVideo')}</p>}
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
