import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import Search from './Search.jsx';
import { Bell, Dices, Film, Heart, Home, LogOut, Menu, Moon, Search as SearchIcon, Smartphone, Sun, User, X } from 'lucide-react';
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

  // menyudagi fon tanlangan bo'limdan kursor ostidagisiga sirg'alib o'tadi
  const links = useRef(null);
  useLayoutEffect(() => {
    const box = links.current;
    const pill = box.querySelector('.nav-pill');
    const move = (target) => {
      const link = target ?? box.querySelector('a.active');
      pill.style.opacity = link ? 1 : 0;
      if (!link) return;
      pill.style.width = `${link.offsetWidth}px`;
      pill.style.height = `${link.offsetHeight}px`;
      pill.style.transform = `translate(${link.offsetLeft}px, ${link.offsetTop}px)`;
    };
    const over = (e) => { const link = e.target.closest('a'); if (link) move(link); };
    const out = () => move();
    box.addEventListener('pointerover', over);
    box.addEventListener('pointerleave', out);
    const resize = new ResizeObserver(out);
    box.querySelectorAll('a').forEach((a) => resize.observe(a));
    move();
    return () => {
      box.removeEventListener('pointerover', over);
      box.removeEventListener('pointerleave', out);
      resize.disconnect();
    };
  }, [pathname, lang, user]);

  const navigate = useNavigate();
  const [rolling, setRolling] = useState(false);
  const random = async () => {
    const current = pathname.startsWith('/movies/') ? pathname.split('/')[2] : '';
    setRolling(true);
    try {
      // shoshqol kamida yarim soniya aylansin
      const [movie] = await Promise.all([get('/movies/random', { not: current }), new Promise((r) => setTimeout(r, 500))]);
      navigate(`/movies/${movie.slug}`);
    } catch {
      navigate('/movies');
    } finally {
      setRolling(false);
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

  // key={n}: son o'zgarganda belgi "sakraydi"
  const count = (n) => (n ? <span key={n} className="badge">{n}</span> : null);

  return (
    <>
      <header className={over ? 'header over' : 'header'}>
        <Link to="/" className="logo"><img src="/favicon.svg" alt="" width="34" height="34" />Parda</Link>
        <button className="btn ghost icon menu-toggle" aria-expanded={open} aria-label={t('nav.menu')} onClick={() => setOpen(!open)}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav className={open ? 'nav open' : 'nav'}>
          <div className="nav-links" ref={links}>
            <span className="nav-pill" aria-hidden="true" />
            <NavLink to="/" end>{t('nav.home')}</NavLink>
            <NavLink to="/movies" end>{t('nav.catalog')}</NavLink>
            <Link to="/movies?genre=animation">{t('nav.cartoons')}</Link>
            <NavLink to="/collections">{t('nav.collections')}</NavLink>
            <NavLink to="/requests">{t('nav.requests')}</NavLink>
            {user?.role === 'admin' && <NavLink to="/admin">{t('nav.admin')}</NavLink>}
          </div>
          <div className="nav-actions">
            <Search />
            <button type="button" className={rolling ? 'icon-btn dice rolling' : 'icon-btn dice'} onClick={random} disabled={rolling} aria-label={t('random')} title={t('random')}><Dices size={19} /></button>
            {install && <button type="button" className="icon-btn" onClick={installApp} aria-label={t('install')} title={t('install')}><Smartphone size={19} /></button>}
            {user && (
              <>
                <NavLink to="/favorites" className="icon-btn" aria-label={t('nav.favorites')} title={t('nav.favorites')}><Heart size={19} />{count(favorites.data?.items.length)}</NavLink>
                <NavLink to="/notifications" className={notes.data?.unread ? 'icon-btn ring' : 'icon-btn'} aria-label={t('nav.notifications')} title={t('nav.notifications')}><Bell size={19} />{count(notes.data?.unread)}</NavLink>
              </>
            )}
            <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={t('theme')} title={t('theme')}><span key={theme} className="theme-icon">{theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}</span></button>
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
      <nav className="tabbar" aria-label={t('nav.menu')}>
        <NavLink to="/" end><Home size={21} /><span>{t('nav.home')}</span></NavLink>
        <NavLink to="/movies" end><Film size={21} /><span>{t('nav.catalog')}</span></NavLink>
        <button type="button" onClick={() => { setOpen(true); setTimeout(() => document.querySelector('.nsearch input')?.focus(), 80); }}><SearchIcon size={21} /><span>{t('tab.search')}</span></button>
        <NavLink to="/favorites"><Heart size={21} /><span>{t('nav.favorites')}</span></NavLink>
        <NavLink to={user ? '/profile' : '/login'}><User size={21} /><span>{t(user ? 'nav.profile' : 'login')}</span></NavLink>
      </nav>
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
