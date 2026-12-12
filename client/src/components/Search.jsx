// Menyudagi qidiruv: kursor kelganda yoki bosilganda silliq uzayadi, ostida jonli natijalar chiqadi.
// Hech narsa yozilmagan bo'lsa, kursor ketishi bilan yana kichik tugmaga aylanadi. "/" ochadi, Esc yopadi.
import { useEffect, useRef, useState } from 'react';
import { Search as SearchIcon, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { get } from '../api.js';
import { useUi } from '../ui.jsx';
import { Poster } from './MovieCard.jsx';

const LEAVE_DELAY = 250; // chetga sal chiqib ketganda darrov yopilmasin

export default function Search() {
  const { t, genreName } = useUi();
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const input = useRef(null);
  const leaveTimer = useRef(0);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const open = hover || focused || text !== '';
  const results = useQuery({ queryKey: ['search', q], queryFn: () => get('/movies', { q, limit: 6 }), enabled: q.length > 0, placeholderData: keepPreviousData });

  const close = () => {
    setText('');
    setQ('');
    setHover(false);
    input.current?.blur();
  };

  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => { close(); }, [pathname]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(leaveTimer.current);
    };
  }, []);

  const enter = (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(leaveTimer.current);
    setHover(true);
  };
  const leave = (e) => {
    if (e.pointerType !== 'mouse') return;
    leaveTimer.current = setTimeout(() => {
      setHover(false);
      if (input.current && !input.current.value) input.current.blur();
    }, LEAVE_DELAY);
  };
  const submit = (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return input.current.focus();
    close();
    return navigate(`/movies?q=${encodeURIComponent(value)}`);
  };

  const items = q ? results.data?.items ?? [] : [];
  return (
    <form
      className={open ? 'nsearch open' : 'nsearch'} role="search" onSubmit={submit} onPointerEnter={enter} onPointerLeave={leave}
      onFocus={() => setFocused(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}
      onKeyDown={(e) => e.key === 'Escape' && close()}
    >
      <button type="submit" className="nsearch-go" aria-label={t('search')} title={`${t('search')} ( / )`}><SearchIcon size={19} /></button>
      <input ref={input} type="text" enterKeyHint="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('search.placeholder')} aria-label={t('search.placeholder')} maxLength={100} autoComplete="off" />
      {text && <button type="button" className="nsearch-clear" onClick={() => { setText(''); setQ(''); input.current.focus(); }} aria-label={t('cancel')}><X size={16} /></button>}
      {q && focused && (
        <div className="search-drop">
          {!results.isFetching && !items.length && <p className="muted">{t('cat.empty')} <Link to="/requests" onClick={close}>{t('req.cta')}</Link></p>}
          <ul>
            {items.map((m) => (
              <li key={m.id}>
                <Link to={`/movies/${m.slug}`} onClick={close}>
                  <Poster movie={m} eager />
                  <span><b>{m.title}</b><small>{m.year}, {m.genres.map(genreName).join(', ')}</small><small>{t('m.code')}: {m.id}</small></span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
