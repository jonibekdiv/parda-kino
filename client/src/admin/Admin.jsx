// Admin panel: dashboard va bo'limlar (interfeys o'zbek tilida)
import { NavLink, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { get } from '../api.js';
import { useSeo } from '../ui.jsx';
import { Query } from '../components/States.jsx';
import NotFound from '../pages/NotFound.jsx';
import Movies from './Movies.jsx';
import { RequestsAdmin, CollectionsAdmin } from './Community.jsx';
import { Users, CommentsAdmin, Reports, Telegram, Genres, Announcements } from './Manage.jsx';
import SecurityLog from './SecurityLog.jsx';

const TOTALS = [
  ['users', 'Jami foydalanuvchilar'], ['movies', 'Jami kinolar'], ['newToday', 'Bugun ro\'yxatdan o\'tgan'], ['activeDay', 'Faol (24 soat)'], ['activeMonth', 'Faol (30 kun)'],
  ['viewsDay', 'Ko\'rishlar (24 soat)'], ['viewsMonth', 'Ko\'rishlar (30 kun)'], ['comments', 'Izohlar'], ['openReports', 'Ochiq shikoyatlar'], ['downloads', 'Yuklab olishlar'],
];

function Bars({ title, items }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="panel">
      <h2>{title}</h2>
      {items.map((i) => <div className="bar" key={i.id}><span>{i.title}</span><b>{i.value}</b><i style={{ width: `${(i.value / max) * 100}%` }} /></div>)}
    </div>
  );
}

function Chart({ title, daily, field }) {
  const max = Math.max(1, ...daily.map((d) => d[field]));
  return (
    <div className="panel">
      <h2>{title}</h2>
      <div className="chart" role="img" aria-label={`${title}: jami ${daily.reduce((s, d) => s + d[field], 0)}`}>{daily.map((d) => <i key={d.day} title={`${d.day}: ${d[field]}`} style={{ height: `${(d[field] / max) * 100}%` }} />)}</div>
      <p className="muted">{daily[0].day} … {daily.at(-1).day}</p>
    </div>
  );
}

function Dashboard() {
  const query = useQuery({ queryKey: ['admin', 'stats'], queryFn: () => get('/admin/stats'), staleTime: 0 });
  return (
    <Query query={query}>
      {({ totals, topViewed, topDownloaded, topGenres, daily }) => (
        <>
          <div className="stats">{TOTALS.map(([key, label]) => <div className="stat" key={key}><b>{totals[key]}</b><span>{label}</span></div>)}</div>
          <div className="panels">
            <Chart title="Kunlik ko'rishlar (30 kun)" daily={daily} field="views" />
            <Chart title="Ro'yxatdan o'tishlar (30 kun)" daily={daily} field="signups" />
            <Bars title="Eng ko'p ko'rilgan" items={topViewed} />
            <Bars title="Eng ko'p yuklab olingan" items={topDownloaded} />
            <Bars title="Mashhur janrlar" items={topGenres} />
          </div>
        </>
      )}
    </Query>
  );
}

const SECTIONS = {
  '': ['Dashboard', Dashboard], movies: ['Kinolar', Movies], requests: ['Buyurtmalar', RequestsAdmin], collections: ['To\'plamlar', CollectionsAdmin],genres: ['Janrlar', Genres], users: ['Foydalanuvchilar', Users],
  comments: ['Izohlar', CommentsAdmin], reports: ['Shikoyatlar', Reports], telegram: ['Telegram bot', Telegram], security: ['Xavfsizlik jurnali', SecurityLog],announcements: ['E\'lonlar', Announcements],
};

export default function Admin() {
  const { section = '' } = useParams();
  useSeo('Boshqaruv paneli');
  if (!SECTIONS[section]) return <NotFound />;
  const Section = SECTIONS[section][1];
  return (
    <div className="page">
      <h1>Boshqaruv paneli</h1>
      <nav className="tabs">{Object.entries(SECTIONS).map(([key, [label]]) => <NavLink key={key} end to={key ? `/admin/${key}` : '/admin'}>{label}</NavLink>)}</nav>
      <Section />
    </div>
  );
}
