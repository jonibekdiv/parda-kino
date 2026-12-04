// Loading, error va empty holatlari
import { useUi } from '../ui.jsx';

export function Loading({ cards = 0 }) {
  const { t } = useUi();
  if (cards) return <div className="grid" aria-busy="true">{Array.from({ length: cards }, (_, i) => <div key={i} className="skeleton poster" />)}</div>;
  return <div className="state" role="status"><span className="spinner" />{t('loading')}</div>;
}

export function ErrorState({ error, retry }) {
  const { t, errorText } = useUi();
  return (
    <div className="state" role="alert">
      <p>{errorText(error)}</p>
      {retry && <button className="btn" onClick={() => retry()}>{t('retry')}</button>}
    </div>
  );
}

export const Empty = ({ text, children }) => <div className="state empty"><p>{text}</p>{children}</div>;

/** React Query natijasi uchun umumiy o'ram */
export function Query({ query, cards, children }) {
  if (query.isPending) return <Loading cards={cards} />;
  if (query.isError) return <ErrorState error={query.error} retry={query.refetch} />;
  return children(query.data);
}
