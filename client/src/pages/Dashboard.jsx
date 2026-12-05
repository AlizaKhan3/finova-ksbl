import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { businessLabel, daysFromToday, pkr, prettyDate, statusLabel } from '../lib/format';
import { Banner, Loading, PageHeader, Pill, StatTile } from '../components/Visuals';
import Icon from '../components/Icons';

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
        let warnings = [];
        if (user.role !== 'borrower') {
          portfolio = await api('/api/portfolio');
          warnings = (await api('/api/warnings')).warnings;
        }
        if (!cancel) setData({ applications: apps.applications, loans: loans.loans, portfolio, warnings });
      } catch (err) {
        if (!cancel) setError(err.message);
      }
    }
    load();
    return () => { cancel = true; };
  }, [user.role]);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Loading label="Loading the desk…" />;

  const overdue = data.loans.flatMap((loan) => loan.installments
    .filter((row) => row.status === 'overdue')
    .map((row) => ({ loan, row })));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}
        title={`${user.name.split(' ')[0]}’s desk`}
        sub={user.role === 'borrower'
          ? 'Track an application, read why it scored the way it did, and see which installment is due.'
          : 'The queue, the book, and the anchors behind each decision.'}
        actions={user.role === 'borrower'
          ? <Link className="btn-gold" to="/apply"><Icon name="plus" className="h-4 w-4" />Apply for a loan</Link>
          : <><Link className="btn-ghost" to="/approvals"><Icon name="checkCircle" className="h-4 w-4" />Approvals</Link><Link className="btn-primary" to="/applications">Open the queue<Icon name="arrowRight" className="h-4 w-4" /></Link></>}
      />

      {overdue.length > 0 && (
        <Banner tone="warn">
          {overdue.length} installment{overdue.length === 1 ? '' : 's'} overdue.
          {' '}
          Next: {overdue[0].loan.reference} · {pkr(overdue[0].row.amountDue)} was due {prettyDate(overdue[0].row.dueDate)}
          {' '}({Math.abs(daysFromToday(overdue[0].row.dueDate))} days).
          {user.role === 'borrower' ? ' Ask your loan officer to record the payment when you pay it.' : ' Open the loan to record it.'}
        </Banner>
      )}

      {data.warnings?.length > 0 && (
        <section className="card p-5 md:p-6">
          <p className="eyebrow">Early warnings</p>
          <h2 className="mt-1 section-title">Loans that need a call</h2>
          <ul className="mt-4 space-y-3">
            {data.warnings.map((item) => (
              <li key={item.loanId} className={`rounded-2xl border p-4 ${item.level === 'critical' ? 'border-rose-200 bg-rose-50' : item.level === 'info' ? 'border-sky-200 bg-sky-50' : 'border-amber-200 bg-amber-50'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link className="font-semibold" to={`/loans/${item.loanId}`}>{item.reference} · {item.borrowerName}</Link>
                  <span className="text-xs font-semibold uppercase tracking-wider">{item.level}</span>
                </div>
                <ul className="mt-2 list-disc pl-5 text-sm text-ink-muted">
                  {item.reasons.map((reason) => <li key={reason}>{reason}</li>)}
                </ul>
                <p className="mt-2 text-sm font-medium">{item.action}</p>
                <button
                  type="button"
                  className="btn-ghost btn-sm mt-3"
                  onClick={() => {
                    const note = window.prompt('Note for acknowledging this alert');
                    if (!note) return;
                    api(`/api/warnings/${item.loanId}/ack`, { method: 'POST', body: { note } })
                      .then(() => setData((current) => ({ ...current, warnings: current.warnings.filter((row) => row.loanId !== item.loanId) })))
                      .catch((err) => setError(err.message));
                  }}
                >Acknowledge</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.portfolio && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile icon="wallet" label="Disbursed" value={pkr(data.portfolio.totals.disbursed)} />
          <StatTile icon="layers" label="Outstanding principal" value={pkr(data.portfolio.totals.outstanding)} />
          <StatTile icon="checkCircle" label="Repayment rate" value={data.portfolio.totals.repaymentRate == null ? '—' : `${Math.round(data.portfolio.totals.repaymentRate * 100)}%`} />
          <StatTile icon="clock" tone="dark" label="Waiting on a decision" value={String(data.portfolio.totals.waitingApplications)} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5 md:p-6">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Applications</h2>
            <Link className="btn-quiet btn-sm" to="/applications">View all<Icon name="arrowRight" className="h-3.5 w-3.5" /></Link>
          </div>
          <ul className="mt-4 divide-y divide-line">
            {data.applications.slice(0, 5).map((app) => (
              <li key={app._id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <Link className="font-semibold hover:underline" to={`/applications/${app._id}`}>{app.reference} · {app.applicantName}</Link>
                  <div className="text-xs text-ink-muted">{businessLabel(app.businessType)} · {pkr(app.loanAmount)} · {prettyDate(app.createdAt)}</div>
                </div>
                <div className="flex items-center gap-2">
                  {app.ai?.score && <span className="rounded-lg bg-canvas px-2 py-1 font-display text-sm font-semibold tabular-nums">{app.ai.score}</span>}
                  <Pill value={app.status} />
                </div>
              </li>
            ))}
            {data.applications.length === 0 && <li className="py-8 text-center text-sm text-ink-muted">No applications yet. Start one to see your score and path to approval.</li>}
          </ul>
          {user.role === 'borrower' && (
            <Link className="btn-primary mt-4 w-full sm:w-auto" to="/apply">Start an application<Icon name="arrowRight" className="h-4 w-4" /></Link>
          )}
        </section>
        <section className="card p-5 md:p-6">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Loans</h2>
            <Link className="btn-quiet btn-sm" to="/loans">View all<Icon name="arrowRight" className="h-3.5 w-3.5" /></Link>
          </div>
          <ul className="mt-4 divide-y divide-line">
            {data.loans.slice(0, 5).map((loan) => (
              <li key={loan._id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <Link className="font-medium hover:underline" to={`/loans/${loan._id}`}>{loan.reference}</Link>
                  <div className="text-xs text-ink-muted">{pkr(loan.principal)} · outstanding {pkr(loan.outstanding)} · EMI {pkr(loan.emi)}</div>
                </div>
                <Pill value={loan.status}>{statusLabel(loan.status)}</Pill>
              </li>
            ))}
            {data.loans.length === 0 && <li className="py-6 text-sm text-ink-muted">No loans yet. An approval creates the schedule.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="card px-4 py-4">
      <div className="text-xs uppercase tracking-wider text-ink-muted">{label}</div>
      <div className="mt-1 section-title">{value}</div>
    </div>
  );
}
