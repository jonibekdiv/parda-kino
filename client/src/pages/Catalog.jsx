// Katalog: filterlar URL'da saqlanadi, qidiruv va saralash backendda bajariladi
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { get } from '../api.js';
import { useUi, useSeo } from '../ui.jsx';
import MovieCard from '../components/MovieCard.jsx';
import { Query, Empty } from '../components/States.jsx';

const SORTS = ['added', 'newest', 'popular', 'views', 'rating', 'trending'];

export default function Catalog() {
  const { t, genreName } = useUi();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const filters = useQuery({ queryKey: ['filters'], queryFn: () => get('/movies/filters') });
  const values = Object.fromEntries([...params].filter(([, v]) => v));
  const movies = useQuery({ queryKey: ['movies', values], queryFn: () => get('/movies', { limit: 18, ...values }), placeholderData: keepPreviousData });
  useSeo(t('nav.catalog'));

  const update = (key, value, keepPage) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (value) next.set(key, value);
    else next.delete(key);
    if (!keepPage) next.delete('page');
    return next;
  }, { replace: !keepPage });

  useEffect(() => { setQ(params.get('q') ?? ''); }, [params]);
  // yozish to'xtagach qidiradi (debounce)
  useEffect(() => {
    if (q === (params.get('q') ?? '')) return undefined;
    const timer = setTimeout(() => update('q', q.trim()), 400);
    return () => clearTimeout(timer);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const select = (key, label, options) => (
    <label>{label}
      <select value={params.get(key) ?? ''} onChange={(e) => update(key, e.target.value)}>
        <option value="">{t('cat.all')}</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );

  return (
    <div className="page">
      <h1>{t('nav.catalog')}</h1>
      <div className="filters">
        <label className="grow">{t('search')}
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} />
        </label>
        {select('genre', t('cat.genre'), (filters.data?.genres ?? []).map((g) => [g.slug, genreName(g)]))}
        {select('year', t('cat.year'), (filters.data?.years ?? []).map((y) => [y, y]))}
        {select('country', t('cat.country'), (filters.data?.countries ?? []).map((c) => [c, c]))}
        {select('language', t('language'), (filters.data?.languages ?? []).map((l) => [l, t(`lang.${l}`)]))}
        <label>{t('cat.sort')}
          <select value={params.get('sort') ?? 'added'} onChange={(e) => update('sort', e.target.value)}>
            {SORTS.map((s) => <option key={s} value={s}>{t(`sort.${s}`)}</option>)}
          </select>
        </label>
        <button className="btn ghost" onClick={() => { setQ(''); setParams({}); }}>{t('cat.reset')}</button>
      </div>
      <Query query={movies} cards={12}>
        {({ items, total, page, pages }) => (!items.length ? <Empty text={t('cat.empty')}><button className="btn" onClick={() => { setQ(''); setParams({}); }}>{t('cat.reset')}</button></Empty> : (
          <>
            <p className="muted">{t('cat.total')}: {total}</p>
            <div className={movies.isPlaceholderData ? 'grid faded' : 'grid'}>{items.map((m) => <MovieCard key={m.id} movie={m} />)}</div>
            {pages > 1 && (
              <nav className="pagination">
                <button className="btn" disabled={page <= 1} onClick={() => update('page', String(page - 1), true)}>{t('prev')}</button>
                <span>{page} / {pages}</span>
                <button className="btn" disabled={page >= pages} onClick={() => update('page', String(page + 1), true)}>{t('next')}</button>
              </nav>
            )}
          </>
        ))}
      </Query>
    </div>
  );
}
