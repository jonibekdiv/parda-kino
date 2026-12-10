import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { api, get } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useUi } from '../ui.jsx';
import { Query, Empty } from './States.jsx';

function CommentForm({ initial = '', label, onSubmit, onCancel }) {
  const { t, errorText } = useUi();
  const [body, setBody] = useState(initial);
  const mutation = useMutation({ mutationFn: () => onSubmit(body), onSuccess: () => setBody('') });
  return (
    <form className="comment-form" onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }}>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('c.placeholder')} aria-label={t('c.placeholder')} required minLength={2} maxLength={1000} rows={3} />
      {mutation.isError && <p className="error" role="alert">{errorText(mutation.error)}</p>}
      <div className="actions">
        <button className="btn primary" disabled={mutation.isPending}>{label}</button>
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>{t('cancel')}</button>}
      </div>
    </form>
  );
}

export default function Comments({ movieId }) {
  const { user } = useAuth();
  const { t, date, errorText } = useUi();
  const client = useQueryClient();
  const key = ['comments', movieId];
  const query = useQuery({ queryKey: key, queryFn: () => get(`/movies/${movieId}/comments`) });
  const [active, setActive] = useState(null); // { id, mode: 'reply' | 'edit' }
  const refresh = () => { setActive(null); return client.invalidateQueries({ queryKey: key }); };
  const run = async (promise) => { try { await promise; await refresh(); } catch (e) { window.alert(errorText(e)); } };

  const post = (parentId) => async (body) => { await api.post(`/movies/${movieId}/comments`, { body, parentId }); await refresh(); };

  const report = async (id) => {
    const reason = window.prompt(t('c.reportPrompt'));
    if (!reason) return;
    try {
      await api.post(`/comments/${id}/report`, { reason });
      window.alert(t('c.reported'));
    } catch (e) {
      window.alert(errorText(e));
    }
  };

  const render = (c, replies = []) => (
    <li key={c.id} className="comment">
      <div className="avatar">{c.avatarUrl ? <img src={c.avatarUrl} alt="" loading="lazy" /> : c.author[0]}</div>
      <div className="comment-body">
        <p className="comment-meta"><strong>{c.author}</strong> {c.score && <span className="gold"><Star size={13} fill="currentColor" /> {c.score}</span>} <time>{date(c.createdAt)}</time> {c.updatedAt && <em>({t('c.edited')})</em>}</p>
        {active?.id === c.id && active.mode === 'edit'
          ? <CommentForm initial={c.body} label={t('save')} onCancel={() => setActive(null)} onSubmit={async (body) => { await api.patch(`/comments/${c.id}`, { body }); await refresh(); }} />
          : <p className="comment-text">{c.body}</p>}
        {user && (
          <div className="comment-actions">
            <button onClick={() => setActive({ id: c.id, mode: 'reply' })}>{t('c.reply')}</button>
            {user.id === c.userId && <button onClick={() => setActive({ id: c.id, mode: 'edit' })}>{t('c.edit')}</button>}
            {(user.id === c.userId || user.role === 'admin') && <button onClick={() => window.confirm(t('c.confirm')) && run(api.delete(`/comments/${c.id}`))}>{t('c.delete')}</button>}
            {user.id !== c.userId && <button onClick={() => report(c.id)}>{t('c.report')}</button>}
          </div>
        )}
        {active?.id === c.id && active.mode === 'reply' && <CommentForm label={t('c.reply')} onSubmit={post(c.id)} onCancel={() => setActive(null)} />}
        {replies.length > 0 && <ul className="replies">{replies.map((r) => render(r))}</ul>}
      </div>
    </li>
  );

  return (
    <section className="section">
      <h2>{t('c.title')}</h2>
      {user ? <CommentForm label={t('c.send')} onSubmit={post(null)} /> : <p className="muted">{t('m.loginNeeded')}</p>}
      <Query query={query}>
        {({ items }) => {
          const top = items.filter((c) => !c.parentId);
          if (!top.length) return <Empty text={t('c.empty')} />;
          return <ul className="comments">{top.map((c) => render(c, items.filter((r) => r.parentId === c.id).reverse()))}</ul>;
        }}
      </Query>
    </section>
  );
}
