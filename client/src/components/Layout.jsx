import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import Search from './Search.jsx';
import { Bell, Dices, Heart, LogOut, Menu, Moon, Smartphone, Sun, X } from 'lucide-react';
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
        <Link to="/" className="logo"><img src="/favicon.svg" alt="" width="34" height="34" />Parda</Link>
        <button className="btn ghost icon menu-toggle" aria-expanded={open} aria-label={t('nav.menu')} onClick={() => setOpen(!open)}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav className={open ? 'nav open' : 'nav'}>
          <div className="nav-links">
            <NavLink to="/" end>{t('nav.home')}</NavLink>
            <NavLink to="/movies" end>{t('nav.catalog')}</NavLink>
            <Link to="/movies?genre=animation">{t('nav.cartoons')}</Link>
            <NavLink to="/collections">{t('nav.collections')}</NavLink>
            <NavLink to="/requests">{t('nav.requests')}</NavLink>
            {user?.role === 'admin' && <NavLink to="/admin">{t('nav.admin')}</NavLink>}
          </div>
          <div className="nav-actions">
            <Search />
            <button type="button" className="icon-btn" onClick={random} aria-label={t('random')} title={t('random')}><Dices size={19} /></button>
            {install && <button type="button" className="icon-btn" onClick={installApp} aria-label={t('install')} title={t('install')}><Smartphone size={19} /></button>}
            {user && (
              <>
                <NavLink to="/favorites" className="icon-btn" aria-label={t('nav.favorites')} title={t('nav.favorites')}><Heart size={19} />{count(favorites.data?.items.length)}</NavLink>
                <NavLink to="/notifications" className="icon-btn" aria-label={t('nav.notifications')} title={t('nav.notifications')}><Bell size={19} />{count(notes.data?.unread)}</NavLink>
              </>
            )}
            <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={t('theme')} title={t('theme')}>{theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}</button>
            <select aria-label={t('language')} value={lang} onChange={(e) => setLang(e.target.value)}>
              {LANGS.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
            </select>
            {user ? (
              <>
                <NavLink to="/profile" className="user-chip" title={t('nav.profile')}>
                  <span className="avatar">{user.avatarUrl ? <img src={user.avatarUrl} alt="" /> : user.firstName[0]}</span>
                  <span className="user-name">{user.firstName}</span>
                </NavLink>
                <button type="button" className="icon-btn" onClick={logout} aria-label={t('logout')} title={t('logout')}><LogOut size={19} /></button>
              </>
            ) : user === null && (
              <>
                <NavLink to="/login" className="login-link">{t('login')}</NavLink>
                <Link to="/register" className="btn primary">{t('register')}</Link>
              </>
            )}
          </div>
        </nav>
      </header>
      <main><div key={pathname} className="route">{children}</div></main>
      <footer className="footer">
        <div>
          <strong className="logo"><img src="/favicon.svg" alt="" width="34" height="34" />Parda</strong>
          <p>{t('home.aboutText')}</p>
        </div>
        <nav>
          <Link to="/movies">{t('nav.catalog')}</Link>
          <Link to="/collections">{t('nav.collections')}</Link>
          <Link to="/requests">{t('nav.requests')}</Link>
          <Link to="/about">{t('nav.about')}</Link>
          <a href="/sitemap.xml">Sitemap</a>
        </nav>
        <small>© {new Date().getFullYear()} Parda. Filmlar: Blender Foundation, CC BY.</small>
      </footer>
    </>
  );
}
