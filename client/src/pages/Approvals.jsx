import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { pkr, prettyDate } from '../lib/format';
import { Banner, Pill } from '../components/Visuals';

export default function Approvals() {
  const [tab, setTab] = useState('awaiting');
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const query = tab === 'awaiting' ? 'awaitingMe=1' : tab === 'mine' ? 'mine=1' : '';
    api(`/api/approvals${query ? `?${query}` : ''}`)
      .then((data) => setRows(data.approvals))
      .catch((err) => setError(err.message));
  }, [tab]);

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">Maker-checker</p>
        <h1 className="mt-1 font-display text-3xl md:text-4xl">Approvals</h1>
        <p className="mt-2 max-w-2xl text-sm text-stone-600">A maker recommends. A different person above the tier approves. Nothing here moves money.</p>
      </div>
      <div className="flex gap-2">
        {[['awaiting', 'Awaiting me'], ['mine', 'Mine'], ['all', 'All']].map(([id, label]) => (
          <button key={id} type="button" className={tab === id ? 'btn-primary' : 'btn-ghost'} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {!rows && !error && <p className="text-sm text-stone-500">Loading approvals…</p>}
      {rows && rows.length === 0 && <p className="text-sm text-stone-500">Nothing in this view.</p>}
      <div className="space-y-3">
        {(rows || []).map((row) => (
          <Link key={row._id} to={`/approvals/${row._id}`} className="card block p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{String(row.action || '').replaceAll('_', ' ')}</span>
              <Pill value={row.status} />
            </div>
            <p className="mt-1 text-sm text-stone-600">
              {pkr(row.amount)} · tier {row.tierRequired} · {row.makerId?.name || 'maker'} · {prettyDate(row.proposedAt)}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
