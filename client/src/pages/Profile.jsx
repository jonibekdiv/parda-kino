// Shaxsiy kabinet
import { useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { api, get } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useUi, useSeo } from '../ui.jsx';
import MovieCard from '../components/MovieCard.jsx';
import { Query, Empty } from '../components/States.jsx';
import { DevLink } from './Auth.jsx';
import { MfaSettings } from '../components/Mfa.jsx';

const TABS = [['', 'u.edit'], ['security', 'u.security'], ['favorites', 'nav.favorites'], ['later', 'u.later'], ['watched', 'u.watched'],['continue', 'u.continue'], ['history', 'u.history'], ['ratings', 'u.ratings'], ['comments', 'u.comments'], ['downloads', 'u.downloads']];

function useSubmit() {
  const { t, errorText } = useUi();
  const [message, setMessage] = useState(null);
  const run = async (fn) => {
    setMessage(null);
    try {
      await fn();
      setMessage({ text: t('saved') });
    } catch (e) {
      setMessage({ text: errorText(e), error: true });
    }
  };
  return [run, message && <p className={message.error ? 'error' : 'notice'} role="status">{message.text}</p>];
}

function Edit() {
  const { user, setUser, reload } = useAuth();
  const { t } = useUi();
  const [form, setForm] = useState({ firstName: user.firstName, lastName: user.lastName, bio: user.bio });
  const [run, message] = useSubmit();
  const [tgUrl, setTgUrl] = useState(null);
  const [devLink, setDevLink] = useState(null);
  const field = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) });
  const avatar = (file) => file && run(async () => {
    const data = new FormData();
    data.append('file', file);
    setUser((await api.post('/me/avatar', data)).data.user);
  });
  return (
    <div className="narrow-block">
      {!user.emailVerified && (
        <div className="notice">
          <p>{t('a.verifyNeeded')}</p>
          <button className="btn" onClick={() => run(async () => setDevLink((await api.post('/auth/resend-verification')).data.devLink))}>{t('a.resend')}</button>
          <DevLink url={devLink} />
        </div>
      )}
      <div className="profile-head">
        <div className="avatar large">{user.avatarUrl ? <img src={user.avatarUrl} alt="" /> : user.firstName[0]}</div>
        <label className="btn">{t('u.avatar')}<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => avatar(e.target.files[0])} /></label>
      </div>
      <form className="form" onSubmit={(e) => { e.preventDefault(); run(async () => setUser((await api.patch('/me', form)).data.user)); }}>
        <label>{t('a.email')}<input value={user.email} readOnly /></label>
        <label>{t('a.firstName')}<input required maxLength={50} {...field('firstName')} /></label>
        <label>{t('a.lastName')}<input maxLength={50} {...field('lastName')} /></label>
        <label>{t('a.bio')}<textarea rows={3} maxLength={500} {...field('bio')} /></label>
        <button className="btn primary">{t('save')}</button>
      </form>
      {message}
      <div className="actions">
        {user.telegramLinked
          ? <button className="btn" onClick={() => run(async () => { await api.delete('/me/telegram-link'); await reload(); })}>{t('u.unlinkTg')}</button>
          : tgUrl
            ? <a className="btn telegram" href={tgUrl} target="_blank" rel="noreferrer">{t('u.openTg')}</a>
            : <button className="btn" onClick={() => run(async () => {
              const { url } = (await api.post('/me/telegram-link')).data;
              if (!url) throw Object.assign(new Error(), { response: { data: { error: t('m.noTelegram') } } });
              setTgUrl(url);
            })}>{t('u.linkTg')}</button>}
      </div>
    </div>
  );
}

function Security() {
  const { start } = useAuth();
  const { t } = useUi();
  const empty = { currentPassword: '', newPassword: '' };
  const [form, setForm] = useState(empty);
  const [run, message] = useSubmit();
  return (
    <div className="narrow-block">
      <form className="form" onSubmit={(e) => { e.preventDefault(); run(async () => { start((await api.post('/auth/change-password', form)).data); setForm(empty); }); }}>
        {Object.keys(empty).map((name) => <label key={name}>{t(`a.${name}`)}<input type="password" required value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} /></label>)}
        <p className="muted">{t('a.passwordHint')}</p>
        <button className="btn primary">{t('save')}</button>
      </form>
      {message}
      <MfaSettings />
    </div>
  );
}

function List({ tab }) {
  const { t, date } = useUi();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['me', tab], queryFn: () => get(`/me/${tab}`), staleTime: 0 });
  const empty = <Empty text={t('u.empty')}><Link className="btn" to="/movies">{t('u.browse')}</Link></Empty>;
  return (
    <Query query={query} cards={6}>
      {({ items }) => {
        if (!items.length) return empty;
        if (tab === 'comments') {
          return <ul className="list">{items.map((c) => <li key={c.id}><Link to={`/movies/${c.slug}`}>{c.title}</Link><p>{c.body}</p><time className="muted">{date(c.createdAt)}</time></li>)}</ul>;
        }
        return (
          <>
            {tab === 'history' && <button className="btn ghost" onClick={async () => { await api.delete('/me/history'); client.invalidateQueries({ queryKey: ['me'] }); }}>{t('u.clear')}</button>}
            <div className="grid">
              {items.map((m, i) => <MovieCard key={`${m.id}-${i}`} movie={m} note={m.score ? <><Star size={13} fill="currentColor" /> {m.score} / 10</> : m.at ? date(m.at) : undefined} />)}
            </div>
          </>
        );
      }}
    </Query>
  );
}

export default function Profile({ only }) {
  const { t } = useUi();
  const params = useParams();
  const tab = only ?? params.tab ?? '';
  const label = TABS.find(([k]) => k === tab)?.[1] ?? 'u.edit';
  useSeo(t(only ? label : 'nav.profile'));
  return (
    <div className="page">
      <h1>{t(only ? label : 'nav.profile')}</h1>
      {!only && <nav className="tabs">{TABS.map(([key, text]) => <NavLink key={key} end to={key ? `/profile/${key}` : '/profile'}>{t(text)}</NavLink>)}</nav>}
      {tab === '' ? <Edit /> : tab === 'security' ? <Security /> : <List key={tab} tab={tab} />}
    </div>
  );
}
