import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { businessLabel, daysFromToday, pkr, prettyDate, statusLabel } from '../lib/format';
import { Banner, Pill } from '../components/Visuals';

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancel = false;
    async function load() {
      try {
        const apps = await api('/api/applications');
        const loans = await api('/api/loans');
        let portfolio = null;
        if (user.role !== 'borrower') {
          portfolio = await api('/api/portfolio');
        }
        if (!cancel) setData({ applications: apps.applications, loans: loans.loans, portfolio });
      } catch (err) {
        if (!cancel) setError(err.message);
      }
    }
    load();
    return () => { cancel = true; };
  }, [user.role]);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <p className="text-sm text-stone-500">Loading the desk…</p>;

  const overdue = data.loans.flatMap((loan) => loan.installments
    .filter((row) => row.status === 'overdue')
    .map((row) => ({ loan, row })));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{user.name.split(' ')[0]}’s desk</h1>
        <p className="mt-1 max-w-2xl text-sm text-stone-600">
          {user.role === 'borrower'
            ? 'Track an application, read why it scored the way it did, and see which installment is due.'
            : 'The queue, the book, and the anchors behind each decision.'}
        </p>
      </div>

      {overdue.length > 0 && (
        <Banner tone="warn">
          {overdue.length} installment{overdue.length === 1 ? '' : 's'} overdue.
          {' '}
          Next: {overdue[0].loan.reference} · {pkr(overdue[0].row.amountDue)} was due {prettyDate(overdue[0].row.dueDate)}
          {' '}({Math.abs(daysFromToday(overdue[0].row.dueDate))} days).
          {user.role === 'borrower' ? ' Ask your loan officer to record the payment when you pay it.' : ' Open the loan to record it.'}
        </Banner>
      )}

      {data.portfolio && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Disbursed" value={pkr(data.portfolio.totals.disbursed)} />
          <Stat label="Outstanding principal" value={pkr(data.portfolio.totals.outstanding)} />
          <Stat label="Repayment rate" value={data.portfolio.totals.repaymentRate == null ? '—' : `${Math.round(data.portfolio.totals.repaymentRate * 100)}%`} />
          <Stat label="Waiting on a decision" value={String(data.portfolio.totals.waitingApplications)} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl">Applications</h2>
            <Link className="text-sm text-forest underline" to="/applications">View all</Link>
          </div>
          <ul className="mt-4 divide-y divide-sand">
            {data.applications.slice(0, 5).map((app) => (
              <li key={app._id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <Link className="font-medium hover:underline" to={`/applications/${app._id}`}>{app.reference} · {app.applicantName}</Link>
                  <div className="text-xs text-stone-500">{businessLabel(app.businessType)} · {pkr(app.loanAmount)} · {prettyDate(app.createdAt)}</div>
                </div>
                <div className="flex items-center gap-2">
                  {app.ai?.score && <span className="text-sm tabular-nums">{app.ai.score}</span>}
                  <Pill value={app.status} />
                </div>
              </li>
            ))}
            {data.applications.length === 0 && <li className="py-6 text-sm text-stone-500">No applications yet.</li>}
          </ul>
          {user.role === 'borrower' && (
            <Link className="btn-primary mt-4" to="/apply">Start an application</Link>
          )}
        </section>
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl">Loans</h2>
            <Link className="text-sm text-forest underline" to="/loans">View all</Link>
          </div>
          <ul className="mt-4 divide-y divide-sand">
            {data.loans.slice(0, 5).map((loan) => (
              <li key={loan._id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <Link className="font-medium hover:underline" to={`/loans/${loan._id}`}>{loan.reference}</Link>
                  <div className="text-xs text-stone-500">{pkr(loan.principal)} · outstanding {pkr(loan.outstanding)} · EMI {pkr(loan.emi)}</div>
                </div>
                <Pill value={loan.status}>{statusLabel(loan.status)}</Pill>
              </li>
            ))}
            {data.loans.length === 0 && <li className="py-6 text-sm text-stone-500">No loans yet. An approval creates the schedule.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="card px-4 py-4">
      <div className="text-xs uppercase tracking-wider text-stone-500">{label}</div>
      <div className="mt-1 font-display text-2xl">{value}</div>
    </div>
  );
}
