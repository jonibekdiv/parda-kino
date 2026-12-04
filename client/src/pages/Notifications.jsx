import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, get } from '../api.js';
import { useUi, useSeo } from '../ui.jsx';
import { Query, Empty } from '../components/States.jsx';

export default function Notifications() {
  const { t, date } = useUi();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['notifications'], queryFn: () => get('/me/notifications'), staleTime: 0 });
  const mark = async (path) => {
    await api.post(path);
    client.invalidateQueries({ queryKey: ['notifications'] });
  };
  useSeo(t('nav.notifications'));
  return (
    <div className="page">
      <h1>{t('nav.notifications')}</h1>
      <Query query={query}>
        {({ items, unread }) => (!items.length ? <Empty text={t('u.empty')} /> : (
          <>
            <button className="btn" disabled={!unread} onClick={() => mark('/me/notifications/read-all')}>{t('n.readAll')}</button>
            <ul className="list">
              {items.map((n) => (
                <li key={n.id} className={n.isRead ? '' : 'unread'}>
                  <strong>{n.title}</strong>
                  <p>{n.body}</p>
                  <div className="comment-actions">
                    <time className="muted">{date(n.createdAt)}</time>
                    {n.link && <Link to={n.link} onClick={() => !n.isRead && mark(`/me/notifications/${n.id}/read`)}>{t('n.open')}</Link>}
                    {!n.isRead && <button onClick={() => mark(`/me/notifications/${n.id}/read`)}>{t('n.read')}</button>}
                  </div>
                </li>
              ))}
            </ul>
          </>
        ))}
      </Query>
    </div>
  );
}
