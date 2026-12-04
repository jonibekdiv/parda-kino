import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { get } from '../api.js';
import { useUi } from '../ui.jsx';
import { Query, Empty } from '../components/States.jsx';

/** So'rov yuboradi, xatoni ko'rsatadi, ro'yxatlarni yangilaydi */
export function useAction() {
  const client = useQueryClient();
  const { errorText } = useUi();
  return async (fn, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return false;
    try {
      await fn();
      await client.invalidateQueries();
      return true;
    } catch (e) {
      window.alert(errorText(e));
      return false;
    }
  };
}

export function Table({ head, items, row }) {
  if (!items.length) return <Empty text="Yozuvlar yo'q" />;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{items.map((item) => <tr key={item.id}>{row(item).map((cell, i) => <td key={i}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function PagedList({ url, head, row, searchable }) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ['admin', url, q, page], queryFn: () => get(url, { q, page }), placeholderData: keepPreviousData, staleTime: 0 });
  return (
    <>
      {searchable && <div className="searchbar"><input type="search" placeholder="Qidirish" aria-label="Qidirish" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>}
      <Query query={query}>
        {(data) => (
          <>
            <Table head={head} items={data.items} row={row} />
            {data.pages > 1 && (
              <nav className="pagination">
                <button className="btn small" disabled={page <= 1} onClick={() => setPage(page - 1)}>Oldingi</button>
                <span>{page} / {data.pages}</span>
                <button className="btn small" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Keyingi</button>
              </nav>
            )}
          </>
        )}
      </Query>
    </>
  );
}
