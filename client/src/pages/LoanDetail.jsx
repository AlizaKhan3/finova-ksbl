import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { daysFromToday, pkr, prettyDate } from '../lib/format';
import { Banner, Pill } from '../components/Visuals';

export default function LoanDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [bundle, setBundle] = useState(null);
  const [error, setError] = useState('');
  const [installmentId, setInstallmentId] = useState('');
  const [amount, setAmount] = useState('');
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const staff = user.role === 'loan_officer' || user.role === 'manager' || user.role === 'admin';

  async function load() {
    const data = await api(`/api/loans/${id}`);
    setBundle(data);
    const next = data.loan.installments.find((row) => row.status !== 'on_time' && row.status !== 'late');
    if (next) {
      setInstallmentId(next._id);
      const remaining = Math.max(0, next.amountDue - (next.amountPaid || 0));
      setAmount(String(Math.round(remaining)));
    }
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [id]);

  if (error && !bundle) return <Banner tone="error">{error}</Banner>;
  if (!bundle) return <p className="text-sm text-stone-500">Loading the loan…</p>;
  const { loan, application } = bundle;

  async function disburse() {
    setBusy(true);
    setError('');
    try {
      await api(`/api/loans/${id}/disburse`, { method: 'POST', body: {} });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function pay(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/api/loans/${id}/repayments`, {
        method: 'POST',
        body: { installmentId, amount: Number(amount), paidAt },
      });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-stone-500">{loan.reference}</div>
          <h1 className="font-display text-3xl md:text-4xl">{loan.borrower?.name || 'Loan'}</h1>
          <p className="mt-1 text-sm text-stone-600">
            {pkr(loan.principal)} at {loan.annualInterestRate}% APR · {loan.tenureMonths} months · EMI {pkr(loan.emi)}
          </p>
        </div>
        <Pill value={loan.status} />
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {application && (
        <p className="text-sm">
          From <Link className="text-forest underline" to={`/applications/${application._id}`}>{application.reference}</Link>
          {application.purpose ? ` · ${application.purpose}` : ''}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card px-4 py-4"><div className="text-xs uppercase tracking-wider text-stone-500">Outstanding principal</div><div className="font-display text-2xl">{pkr(loan.outstanding)}</div></div>
        <div className="card px-4 py-4"><div className="text-xs uppercase tracking-wider text-stone-500">Paid so far</div><div className="font-display text-2xl">{pkr(loan.totalPaid)}</div></div>
        <div className="card px-4 py-4"><div className="text-xs uppercase tracking-wider text-stone-500">{loan.disbursedAt ? 'Disbursed' : 'Approved'}</div><div className="font-display text-2xl">{prettyDate(loan.disbursedAt || loan.approvedAt)}</div></div>
      </div>

      {staff && loan.status === 'approved' && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm">Approved, not disbursed. Disbursing starts the due dates from today and writes a disbursement anchor.</p>
          <button className="btn-primary" type="button" disabled={busy} onClick={disburse}>Disburse</button>
        </div>
      )}

      <div className="space-y-3 md:hidden">
        {loan.installments.map((row) => {
          const days = daysFromToday(row.dueDate);
          return (
            <article key={row._id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">Installment {row.number}</div>
                  <div className="text-sm text-stone-500">Due {prettyDate(row.dueDate)}</div>
                  {row.status === 'overdue' && <div className="text-xs text-clay">{Math.abs(days)} days overdue</div>}
                </div>
                <Pill value={row.status} />
              </div>
              <div className="mt-3 flex items-baseline justify-between text-sm">
                <span className="tabular-nums font-semibold">{pkr(row.amountDue)}</span>
                <span className="text-stone-500">{row.amountPaid ? `Paid ${pkr(row.amountPaid)}` : 'Not paid yet'}</span>
              </div>
            </article>
          );
        })}
      </div>
      <section className="card hidden overflow-x-auto md:block">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-sand text-xs uppercase tracking-wider text-stone-500">
            <tr>
              <th className="px-4 py-3 font-medium">#</th>
              <th className="px-4 py-3 font-medium">Due</th>
              <th className="px-4 py-3 font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Paid</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {loan.installments.map((row) => {
              const days = daysFromToday(row.dueDate);
              return (
                <tr key={row._id} className="border-b border-sand/70 last:border-0">
                  <td className="px-4 py-3">{row.number}</td>
                  <td className="px-4 py-3">
                    {prettyDate(row.dueDate)}
                    {row.status === 'overdue' && <div className="text-xs text-clay">{Math.abs(days)} days overdue</div>}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{pkr(row.amountDue, 0)}</td>
                  <td className="px-4 py-3 tabular-nums">{row.amountPaid ? pkr(row.amountPaid) : '—'}</td>
                  <td className="px-4 py-3"><Pill value={row.status} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {staff && loan.status === 'active' && (
        <form className="card space-y-4 p-5" onSubmit={pay}>
          <h2 className="font-display text-2xl">Record a payment</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <label>
              <span className="label">Installment</span>
              <select className="field" value={installmentId} onChange={(event) => {
                const next = loan.installments.find((row) => row._id === event.target.value);
                setInstallmentId(event.target.value);
                if (next) setAmount(String(Math.round(next.amountDue - (next.amountPaid || 0))));
              }}>
                {loan.installments.filter((row) => row.status !== 'on_time' && row.status !== 'late').map((row) => (
                  <option key={row._id} value={row._id}>#{row.number} · due {prettyDate(row.dueDate)}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Amount (PKR)</span>
              <input className="field" type="number" min="1" value={amount} onChange={(event) => setAmount(event.target.value)} required />
            </label>
            <label>
              <span className="label">Paid on</span>
              <input className="field" type="date" value={paidAt} onChange={(event) => setPaidAt(event.target.value)} required />
            </label>
          </div>
          <p className="text-xs text-stone-500">Paid within 3 days of the due date counts as on time. Later payments are marked late.</p>
          <button className="btn-primary" disabled={busy} type="submit">{busy ? 'Saving…' : 'Record payment'}</button>
        </form>
      )}
      {!staff && <p className="text-sm text-stone-600">Payments are recorded by your loan officer when you pay at the branch.</p>}
    </div>
  );
}
