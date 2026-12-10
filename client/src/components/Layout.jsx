import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import Search from './Search.jsx';
import { Bell, Dices, Moon, Smartphone, Sun } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth.jsx';
import { useUi } from '../ui.jsx';
import { get } from '../api.js';
import { LANGS } from '../i18n.js';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const { t, lang, setLang, theme, toggleTheme } = useUi();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const notes = useQuery({ queryKey: ['notifications'], queryFn: () => get('/me/notifications'), enabled: !!user, refetchInterval: 60000 });
  const favorites = useQuery({ queryKey: ['me', 'favorites'], queryFn: () => get('/me/favorites'), enabled: !!user });

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  // bosh sahifada menyu banner ustida shaffof turadi, aylantirilganda to'qlashadi
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const over = pathname === '/' && !scrolled && !open;

  const navigate = useNavigate();
  const random = async () => {
    const current = pathname.startsWith('/movies/') ? pathname.split('/')[2] : '';
    try {
      navigate(`/movies/${(await get('/movies/random', { not: current })).slug}`);
    } catch {
      navigate('/movies');
    }
  };

  // brauzer "ilova qilib o'rnatish" mumkinligini bildirsa tugma chiqadi
  const [install, setInstall] = useState(null);
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setInstall(e); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);
  const installApp = async () => {
    await install.prompt();
    setInstall(null);
  };

  const count = (n) => (n ?<span className="badge">{n}</span> : null);

  return (
    <>
      <header className={over ? 'header over' : 'header'}>
        <Link to="/" className="logo">Parda</Link>
        <button className="btn ghost menu-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{t('nav.menu')}</button>
        <nav className={open ? 'nav open' : 'nav'}>
          <NavLink to="/" end>{t('nav.home')}</NavLink>
          <NavLink to="/movies" end>{t('nav.catalog')}</NavLink>
          <Link to="/movies?genre=animation">{t('nav.cartoons')}</Link>
          <NavLink to="/collections">{t('nav.collections')}</NavLink>
          <NavLink to="/requests">{t('nav.requests')}</NavLink>
          {user && <NavLink to="/favorites">{t('nav.favorites')}{count(favorites.data?.items.length)}</NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin">{t('nav.admin')}</NavLink>}
          <span className="spacer" />
          <Search />
          <button type="button" className="btn ghost icon" onClick={random} aria-label={t('random')} title={t('random')}><Dices size={19} /></button>
          {install && <button type="button" className="btn ghost" onClick={installApp}><Smartphone size={17} /> {t('install')}</button>}
          <select aria-label={t('language')} value={lang} onChange={(e) => setLang(e.target.value)}>
            {LANGS.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
          </select>
          <button className="btn ghost icon" onClick={toggleTheme} aria-label={t('theme')} title={t('theme')}>{theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}</button>
          {user ? (
            <>
              <NavLink to="/notifications" aria-label={t('nav.notifications')} title={t('nav.notifications')}><Bell size={19} />{count(notes.data?.unread)}</NavLink>
              <NavLink to="/profile">{user.firstName}</NavLink>
              <button className="btn ghost" onClick={logout}>{t('logout')}</button>
            </>
          ) : user === null && (
            <>
              <NavLink to="/login">{t('login')}</NavLink>
              <Link to="/register" className="btn primary">{t('register')}</Link>
            </>
          )}
        </nav>
      </header>
      <main><div key={pathname} className="route">{children}</div></main>
      <footer className="footer">
        <div>
          <strong className="logo">Parda</strong>
          <p>{t('home.aboutText')}</p>
        </div>
        <nav>
          <Link to="/movies">{t('nav.catalog')}</Link>
          <Link to="/about">{t('nav.about')}</Link>
          <a href="/sitemap.xml">Sitemap</a>
        </nav>
        <small>© {new Date().getFullYear()} Parda. Filmlar: Blender Foundation, CC BY.</small>
      </footer>
    </>
  );
}
