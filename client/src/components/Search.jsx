// Jonli qidiruv: yozayotganda posterli natijalar chiqadi. "/" tugmasi ochadi, Esc yopadi.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search as SearchIcon, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { get } from '../api.js';
import { useUi } from '../ui.jsx';
import { Poster } from './MovieCard.jsx';

export default function Search() {
  const { t, genreName } = useUi();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const results = useQuery({ queryKey: ['search', q], queryFn: () => get('/movies', { q, limit: 6 }), enabled: open && q.length > 0, placeholderData: keepPreviousData });

  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => { setOpen(false); setText(''); }, [pathname]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
      else if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const items = q ? results.data?.items ?? [] : [];
  return (
    <>
      <button type="button" className="btn ghost icon" onClick={() => setOpen(true)} aria-label={t('search')} title={`${t('search')} ( / )`}><SearchIcon size={19} /></button>
      {open && createPortal(
        <div className="search-overlay" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="search-box" role="dialog" aria-modal="true" aria-label={t('search')}>
            <form onSubmit={(e) => { e.preventDefault(); setOpen(false); navigate(`/movies?q=${encodeURIComponent(text.trim())}`); }}>
              <input autoFocus type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('search.placeholder')} aria-label={t('search.placeholder')} maxLength={100} />
              <button type="button" className="btn ghost" onClick={() => setOpen(false)} aria-label={t('cancel')}><X size={18} /></button>
            </form>
            {q && !results.isFetching && !items.length && <p className="muted">{t('cat.empty')} <Link to="/requests" onClick={() => setOpen(false)}>{t('req.cta')}</Link></p>}
            <ul>
              {items.map((m) => (
                <li key={m.id}>
                  <Link to={`/movies/${m.slug}`} onClick={() => setOpen(false)}>
                    <Poster movie={m} eager />
                    <span><b>{m.title}</b><small>{m.year}, {m.genres.map(genreName).join(', ')}</small><small>{t('m.code')}: {m.id}</small></span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
