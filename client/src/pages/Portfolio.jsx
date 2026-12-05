import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { pkr } from '../lib/format';
import { Banner } from '../components/Visuals';

const COLORS = { Low: '#2d6a4f', Medium: '#a67c2d', High: '#8c3a32' };

export default function Portfolio() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/portfolio').then(setData).catch((err) => setError(err.message));
  }, []);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <p className="text-sm text-stone-500">Loading the portfolio…</p>;
  const rate = data.totals.repaymentRate == null ? 'No installment due yet' : `${Math.round(data.totals.repaymentRate * 100)}% of due installments collected`;
  const performance = [
    { name: 'On time', count: data.performance.onTime, fill: '#2d6a4f' },
    { name: 'Late', count: data.performance.late, fill: '#a67c2d' },
    { name: 'Overdue', count: data.performance.overdue, fill: '#8c3a32' },
    { name: 'Upcoming', count: data.performance.pending, fill: '#a8a29e' },
  ];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">Portfolio</h1>
        <p className="mt-1 max-w-2xl text-sm text-stone-600">
          Outstanding is remaining principal. The repayment rate uses installments that are already due.
          {data.model ? ` Scoring model ${data.model.version}, holdout AUC ${data.model.metrics?.holdoutAuc} on synthetic labels.` : ' Scoring service is offline, so new files use the points fallback.'}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total disbursed" value={pkr(data.totals.disbursed)} />
        <Stat label="Outstanding" value={pkr(data.totals.outstanding)} />
        <Stat label="Repayment rate" value={data.totals.repaymentRate == null ? '—' : `${Math.round(data.totals.repaymentRate * 100)}%`} detail={rate} />
        <Stat label="Active loans" value={String(data.totals.activeLoans)} detail={`${data.totals.borrowers} borrowers · ${data.totals.waitingApplications} waiting`} />
        <Stat label="PAR30" value={pkr(data.totals.par30 || 0)} detail="Outstanding with a payment over 30 days past due" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-display text-2xl">Risk distribution</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.risk}>
                <CartesianGrid stroke="#e4dccb" vertical={false} />
                <XAxis dataKey="band" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {data.risk.map((row) => <Cell key={row.band} fill={COLORS[row.band]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card p-5">
          <h2 className="font-display text-2xl">Installment performance</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={performance}>
                <CartesianGrid stroke="#e4dccb" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {performance.map((row) => <Cell key={row.name} fill={row.fill} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
      <section className="card p-5">
        <h2 className="font-display text-2xl">Disbursed by month</h2>
        {data.monthly.length === 0 ? <p className="mt-3 text-sm text-stone-500">No disbursements yet.</p> : (
          <ul className="mt-4 space-y-2 text-sm">
            {data.monthly.map((row) => (
              <li key={row.month} className="flex items-center justify-between gap-3">
                <span>{row.month}</span>
                <span className="tabular-nums">{pkr(row.disbursed)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, detail }) {
  return (
    <div className="card px-4 py-4">
      <div className="text-xs uppercase tracking-wider text-stone-500">{label}</div>
      <div className="mt-1 font-display text-3xl">{value}</div>
      {detail && <div className="mt-1 text-xs text-stone-500">{detail}</div>}
    </div>
  );
}
