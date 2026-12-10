// Admin: kino buyurtmalari va to'plamlar
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, get } from '../api.js';
import { Query } from '../components/States.jsx';
import { Table, useAction } from './shared.jsx';

const STATUS = { new: 'Yangi', added: 'Qo\'shildi', rejected: 'Rad etildi' };

export function RequestsAdmin() {
  const action = useAction();
  const query = useQuery({ queryKey: ['admin', 'requests'], queryFn: () => get('/admin/requests'), staleTime: 0 });
  const set = (id, status) => action(() => api.patch(`/admin/requests/${id}`, { status }));
  return (
    <Query query={query}>
      {({ items }) => (
        <Table head={['Kino', 'Izoh', 'Kimdan', 'Holat', 'Amallar']} items={items} row={(r) => [
          r.title, r.note || '—', r.author, STATUS[r.status],
          r.status === 'new' ? (
            <div className="actions">
              <button className="btn small" onClick={() => set(r.id, 'added')}>Qo'shildi</button>
              <button className="btn small" onClick={() => set(r.id, 'rejected')}>Rad etish</button>
            </div>
          ) : '—',
        ]} />
      )}
    </Query>
  );
}

export function CollectionsAdmin() {
  const action = useAction();
  const [form, setForm] = useState({ uz: '', ru: '', en: '' });
  const collections = useQuery({ queryKey: ['collections'], queryFn: () => get('/collections'), staleTime: 0 });
  const movies = useQuery({ queryKey: ['admin', 'all-movies'], queryFn: () => get('/admin/movies', { limit: 50 }) });
  return (
    <>
      <form className="admin-form" onSubmit={async (e) => { e.preventDefault(); if (await action(() => api.post('/admin/collections', form))) setForm({ uz: '', ru: '', en: '' }); }}>
        {[['uz', 'Nomi (o\'zbekcha)'], ['ru', 'Nomi (ruscha)'], ['en', 'Nomi (inglizcha)']].map(([key, label]) => <label key={key}>{label}<input required minLength={2} maxLength={60} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>)}
        <div className="actions wide"><button className="btn primary">To'plam yaratish</button></div>
      </form>
      <Query query={collections}>
        {({ items }) => items.map((c) => (
          <div className="panel collection-admin" key={c.id}>
            <div className="section-head">
              <h2>{c.uz} ({c.count})</h2>
              <button className="btn small" onClick={() => action(() => api.delete(`/admin/collections/${c.id}`), `"${c.uz}" to'plami o'chirilsinmi?`)}>To'plamni o'chirish</button>
            </div>
            <div className="checks">
              {movies.data?.items.map((m) => (
                <label key={m.id}>
                  <input type="checkbox" checked={c.movieIds.includes(m.id)} onChange={(e) => action(() => api[e.target.checked ? 'put' : 'delete'](`/admin/collections/${c.id}/movies/${m.id}`))} />
                  {m.title}
                </label>
              ))}
            </div>
          </div>
        ))}
      </Query>
    </>
  );
}
