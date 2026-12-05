import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { businessLabel, pkr, prettyDate } from '../lib/format';
import { Banner, Pill } from '../components/Visuals';

export default function Applications() {
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (q.trim()) params.set('q', q.trim());
    const query = params.toString();
    api(`/api/applications${query ? `?${query}` : ''}`)
      .then((data) => setRows(data.applications))
      .catch((err) => setError(err.message));
  }, [status, q]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl md:text-4xl">{user.role === 'borrower' ? 'Your applications' : 'Application queue'}</h1>
          <p className="mt-1 text-sm text-stone-600">Higher scores are safer. The officer still decides.</p>
        </div>
        {user.role === 'borrower' && <Link className="btn-primary" to="/apply">New application</Link>}
      </div>
      <div className="flex flex-wrap gap-2">
        <input className="field w-full sm:max-w-xs" placeholder="Search name, city, reference" value={q} onChange={(event) => setQ(event.target.value)} />
        <select className="field w-full sm:max-w-[180px]" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          <option value="submitted">Waiting</option>
          <option value="approved">Approved</option>
          <option value="disbursed">Disbursed</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {!rows && !error && <p className="text-sm text-stone-500">Loading applications…</p>}
      {rows && (
        <div className="space-y-3 md:hidden">
          {rows.map((app) => (
            <Link key={app._id} to={`/applications/${app._id}`} className="card block p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-medium">{app.reference}</div>
                  <div className="text-xs text-stone-500">{prettyDate(app.createdAt)}</div>
                </div>
                <Pill value={app.status} />
              </div>
              <div className="mt-2 text-sm">{app.applicantName}</div>
              <div className="text-xs text-stone-500">{businessLabel(app.businessType)} · {app.city}</div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="tabular-nums">{pkr(app.loanAmount)} · {app.tenureMonths} mo</span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums">{app.ai?.score ?? '—'}</span>
                  {app.ai?.riskBand && <Pill value={app.ai.riskBand} />}
                </span>
              </div>
            </Link>
          ))}
          {rows.length === 0 && <p className="text-sm text-stone-500">Nothing in this view.</p>}
        </div>
      )}
      {rows && (
        <div className="card hidden overflow-x-auto md:block">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-sand text-xs uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-4 py-3 font-medium">Reference</th>
                <th className="px-4 py-3 font-medium">Borrower</th>
                <th className="px-4 py-3 font-medium">Request</th>
                <th className="px-4 py-3 font-medium">Score</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((app) => (
                <tr key={app._id} className="border-b border-sand/70 last:border-0">
                  <td className="px-4 py-3">
                    <Link className="font-medium text-forest underline" to={`/applications/${app._id}`}>{app.reference}</Link>
                    <div className="text-xs text-stone-500">{prettyDate(app.createdAt)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div>{app.applicantName}</div>
                    <div className="text-xs text-stone-500">{businessLabel(app.businessType)} · {app.city}</div>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{pkr(app.loanAmount)} · {app.tenureMonths} mo</td>
                  <td className="px-4 py-3">
                    <div className="tabular-nums">{app.ai?.score ?? '—'}</div>
                    {app.ai?.riskBand && <Pill value={app.ai.riskBand} />}
                  </td>
                  <td className="px-4 py-3"><Pill value={app.status} /></td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td className="px-4 py-8 text-stone-500" colSpan={5}>Nothing in this view.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
