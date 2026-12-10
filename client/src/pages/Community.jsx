// Kino buyurtma qilish va to'plamlar sahifalari
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, get } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useUi, useSeo } from '../ui.jsx';
import MovieCard from '../components/MovieCard.jsx';
import { CollectionCards } from '../components/Showcase.jsx';
import { Query, Empty } from '../components/States.jsx';
import NotFound from './NotFound.jsx';

function MyRequests() {
  const { t, date } = useUi();
  const query = useQuery({ queryKey: ['me', 'requests'], queryFn: () => get('/requests/mine'), staleTime: 0 });
  return (
    <Query query={query}>
      {({ items }) => (!items.length ? <Empty text={t('u.empty')} /> : (
        <ul className="list">
          {items.map((r) => (
            <li key={r.id}>
              <strong>{r.title}</strong> <span className={`status ${r.status}`}>{t(`req.${r.status}`)}</span>
              {r.note && <p>{r.note}</p>}
              <time className="muted">{date(r.createdAt)}</time>
            </li>
          ))}
        </ul>
      ))}
    </Query>
  );
}

export function Requests() {
  const { user } = useAuth();
  const { t, errorText } = useUi();
  const client = useQueryClient();
  const [form, setForm] = useState({ title: '', note: '' });
  const [message, setMessage] = useState(null);
  useSeo(t('nav.requests'), t('req.lead'));

  const send = async (e) => {
    e.preventDefault();
    try {
      await api.post('/requests', form);
      setForm({ title: '', note: '' });
      setMessage({ text: t('req.sent') });
      client.invalidateQueries({ queryKey: ['me', 'requests'] });
    } catch (err) {
      setMessage({ text: errorText(err), error: true });
    }
  };

  return (
    <div className="page narrow">
      <h1>{t('nav.requests')}</h1>
      <p className="muted">{t('req.lead')}</p>
      {!user ? <Link className="btn primary" to="/login" state={{ from: '/requests' }}>{t('login')}</Link> : (
        <>
          <form className="form" onSubmit={send}>
            <label>{t('req.title')}<input required minLength={2} maxLength={150} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
            <label>{t('req.note')}<textarea rows={3} maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
            <button className="btn primary">{t('req.send')}</button>
          </form>
          {message && <p className={message.error ? 'error' : 'notice'} role="status">{message.text}</p>}
          <MyRequests />
        </>
      )}
    </div>
  );
}

export function CollectionList() {
  const { t } = useUi();
  const query = useQuery({ queryKey: ['collections'], queryFn: () => get('/collections') });
  useSeo(t('nav.collections'));
  return (
    <div className="page">
      <h1>{t('nav.collections')}</h1>
      <Query query={query}>
        {({ items }) => (items.some((c) => c.count) ? <CollectionCards items={items.filter((c) => c.count)} /> : <Empty text={t('u.empty')} />)}
      </Query>
    </div>
  );
}

export function CollectionPage() {
  const { slug } = useParams();
  const { t, genreName } = useUi();
  const query = useQuery({ queryKey: ['collection', slug], queryFn: () => get(`/collections/${slug}`) });
  useSeo(query.data && genreName(query.data));
  if (query.error?.response?.status === 404) return <NotFound />;
  return (
    <div className="page">
      <Query query={query} cards={6}>
        {(c) => (
          <>
            <h1>{genreName(c)}</h1>
            {c.items.length ? <div className="grid">{c.items.map((m) => <MovieCard key={m.id} movie={m} />)}</div> : <Empty text={t('u.empty')} />}
          </>
        )}
      </Query>
    </div>
  );
}
