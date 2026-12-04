// Foydalanuvchilar, izohlar, shikoyatlar, Telegram bot, janrlar va e'lonlar
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, get } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Query } from '../components/States.jsx';
import { PagedList, Table, useAction } from './shared.jsx';

const day = (v) => new Date(v).toLocaleString('uz-UZ');

export function Users() {
  const { user: me } = useAuth();
  const action = useAction();
  const [profile, setProfile] = useState(null);
  const patch = (id, body, text) => action(() => api.patch(`/admin/users/${id}`, body), text);
  return (
    <>
      {profile && (
        <div className="panel">
          <h2>{profile.firstName} {profile.lastName}</h2>
          <p>{profile.email}, {profile.role}. Ro'yxatdan o'tgan: {day(profile.createdAt)}. Oxirgi faollik: {day(profile.lastActiveAt)}.</p>
          <p>Sevimlilar: {profile.favorites}. Izohlar: {profile.comments}. Reytinglar: {profile.ratings}. Yuklab olishlar: {profile.downloads}.</p>
          {profile.bio && <p>{profile.bio}</p>}
          <button className="btn small" onClick={() => setProfile(null)}>Yopish</button>
        </div>
      )}
      <PagedList url="/admin/users" searchable head={['ID', 'Email', 'Ism', 'Rol', 'Holat', 'Amallar']} row={(u) => [
        u.id, u.email, `${u.firstName} ${u.lastName}`,
        <select aria-label="Rol" value={u.role} disabled={u.id === me.id} onChange={(e) => patch(u.id, { role: e.target.value }, `${u.email} roli "${e.target.value}" qilinsinmi?`)}><option>user</option><option>admin</option></select>,
        u.isBlocked ? 'Bloklangan' : 'Faol',
        <div className="actions">
          <button className="btn small" onClick={() => action(async () => setProfile((await api.get(`/admin/users/${u.id}`)).data))}>Profil</button>
          {u.id !== me.id && <button className="btn small" onClick={() => patch(u.id, { isBlocked: !u.isBlocked })}>{u.isBlocked ? 'Blokdan chiqarish' : 'Bloklash'}</button>}
        </div>,
      ]} />
    </>
  );
}

export function CommentsAdmin() {
  const action = useAction();
  return (
    <PagedList url="/admin/comments" searchable head={['Muallif', 'Kino', 'Izoh', 'Sana', 'Amallar']} row={(c) => [
      c.author, <Link to={`/movies/${c.slug}`}>{c.title}</Link>, <>{c.body}{c.isHidden && <em className="muted"> (yashirin)</em>}</>, day(c.createdAt),
      <div className="actions">
        <button className="btn small" onClick={() => action(() => api.patch(`/admin/comments/${c.id}`, { isHidden: !c.isHidden }))}>{c.isHidden ? 'Ko\'rsatish' : 'Yashirish'}</button>
        <button className="btn small" onClick={() => action(() => api.delete(`/admin/comments/${c.id}`), 'Izoh o\'chirilsinmi?')}>O'chirish</button>
      </div>,
    ]} />
  );
}

function List({ url, head, row }) {
  const query = useQuery({ queryKey: ['admin', url], queryFn: () => get(url), staleTime: 0 });
  return <Query query={query}>{({ items }) => <Table head={head} items={items} row={row} />}</Query>;
}

export function Reports() {
  const action = useAction();
  return (
    <List url="/admin/reports" head={['Izoh', 'Muallif', 'Shikoyatchi', 'Sabab', 'Holat', 'Amallar']} row={(r) => [
      r.body, r.author, r.reporter, r.reason, r.status === 'open' ? 'Ochiq' : 'Yopilgan',
      <div className="actions">
        <button className="btn small" onClick={() => action(() => api.patch(`/admin/comments/${r.commentId}`, { isHidden: !r.isHidden }))}>{r.isHidden ? 'Izohni ko\'rsatish' : 'Izohni yashirish'}</button>
        <button className="btn small" onClick={() => action(() => api.delete(`/admin/comments/${r.commentId}`), 'Izoh o\'chirilsinmi?')}>Izohni o'chirish</button>
        {r.status === 'open' && <button className="btn small" onClick={() => action(() => api.post(`/admin/reports/${r.id}/resolve`))}>Yopish</button>}
      </div>,
    ]} />
  );
}

function SimpleForm({ fields, submit, onSubmit }) {
  const [values, setValues] = useState({});
  const action = useAction();
  return (
    <form className="admin-form" onSubmit={async (e) => { e.preventDefault(); if (await action(() => onSubmit(values))) setValues({}); }}>
      {fields.map(([name, label, placeholder]) => <label key={name}>{label}<input required placeholder={placeholder} value={values[name] ?? ''} onChange={(e) => setValues({ ...values, [name]: e.target.value })} /></label>)}
      <div className="actions wide"><button className="btn primary">{submit}</button></div>
    </form>
  );
}

export function Telegram() {
  const action = useAction();
  const stats = useQuery({ queryKey: ['admin', 'stats'], queryFn: () => get('/admin/stats') });
  return (
    <>
      <div className="stats">
        {[['botUsers', 'Bot foydalanuvchilari'], ['botActiveDay', 'Botda faol (24 soat)'], ['downloads', 'Yuklab olishlar']].map(([k, label]) => <div className="stat" key={k}><b>{stats.data?.totals[k] ?? '…'}</b><span>{label}</span></div>)}
      </div>
      <p className="notice">Kino faylini bog'lash: videoni botga "/attach KINO_ID" izohi bilan yuboring yoki kino formasida file_id ni kiriting. Majburiy obuna ishlashi uchun bot har bir kanalda administrator bo'lishi kerak.</p>
      <h2>Majburiy obuna kanallari</h2>
      <SimpleForm submit="Kanal qo'shish" onSubmit={(v) => api.post('/admin/channels', v)} fields={[['title', 'Kanal nomi', 'Parda yangiliklari'], ['chatId', 'Kanal ID', '@kanal_nomi'], ['inviteUrl', 'Obuna havolasi', 'https://t.me/kanal_nomi']]} />
      <List url="/admin/channels" head={['Nomi', 'Chat ID', 'Havola', 'Holat', 'Amallar']} row={(c) => [
        c.title, c.chatId, <a href={c.inviteUrl} target="_blank" rel="noreferrer">{c.inviteUrl}</a>, c.isActive ? 'Faol' : 'O\'chiq',
        <div className="actions">
          <button className="btn small" onClick={() => action(() => api.patch(`/admin/channels/${c.id}`, { isActive: !c.isActive }))}>{c.isActive ? 'O\'chirib qo\'yish' : 'Yoqish'}</button>
          <button className="btn small" onClick={() => action(() => api.delete(`/admin/channels/${c.id}`), 'Kanal o\'chirilsinmi?')}>O'chirish</button>
        </div>,
      ]} />
      <h2>Yuklab olishlar tarixi</h2>
      <List url="/admin/downloads" head={['Kino', 'Telegram', 'Email', 'Sana']} row={(d) => [d.title, d.username ? `@${d.username}` : d.telegramId, d.email ?? '—', day(d.createdAt)]} />
    </>
  );
}

export function Genres() {
  const action = useAction();
  const query = useQuery({ queryKey: ['filters'], queryFn: () => get('/movies/filters'), staleTime: 0 });
  return (
    <>
      <SimpleForm submit="Janr qo'shish" onSubmit={(v) => api.post('/admin/genres', v)} fields={[['uz', 'O\'zbekcha'], ['ru', 'Ruscha'], ['en', 'Inglizcha']]} />
      <Query query={query}>
        {({ genres }) => <Table head={['O\'zbekcha', 'Ruscha', 'Inglizcha', 'Kinolar', '']} items={genres} row={(g) => [g.uz, g.ru, g.en, g.count, <button className="btn small" onClick={() => action(() => api.delete(`/admin/genres/${g.id}`), `"${g.uz}" janri o'chirilsinmi?`)}>O'chirish</button>]} />}
      </Query>
    </>
  );
}

export function Announcements() {
  const [sent, setSent] = useState(null);
  return (
    <>
      <p>E'lon barcha foydalanuvchilarning bildirishnomalariga yuboriladi.</p>
      <SimpleForm submit="E'lon yuborish" onSubmit={async (v) => setSent((await api.post('/admin/announcements', v)).data.sent)} fields={[['title', 'Sarlavha'], ['body', 'Matn']]} />
      {sent !== null && <p className="notice" role="status">E'lon {sent} ta foydalanuvchiga yuborildi.</p>}
    </>
  );
}
