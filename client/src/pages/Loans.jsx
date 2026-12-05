import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { pkr, prettyDate } from '../lib/format';
import { Banner, Pill } from '../components/Visuals';

export default function Loans() {
  const [loans, setLoans] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/loans').then((data) => setLoans(data.loans)).catch((err) => setError(err.message));
  }, []);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!loans) return <p className="text-sm text-stone-500">Loading loans…</p>;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">Loans</h1>
        <p className="mt-1 text-sm text-stone-600">A schedule is created on approval. Installments start one month after disbursement.</p>
      </div>
      <div className="space-y-3 md:hidden">
        {loans.map((loan) => (
          <Link key={loan._id} to={`/loans/${loan._id}`} className="card block p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-base font-semibold">{loan.reference}</div>
                <div className="text-sm text-stone-500">{loan.borrower?.name || 'Borrower'}</div>
              </div>
              <Pill value={loan.status} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div><div className="text-xs text-stone-500">Principal</div><div className="tabular-nums">{pkr(loan.principal)}</div></div>
              <div><div className="text-xs text-stone-500">EMI</div><div className="tabular-nums">{pkr(loan.emi)}</div></div>
            </div>
          </Link>
        ))}
        {loans.length === 0 && <p className="text-sm text-stone-500">No loans on this desk yet.</p>}
      </div>
      <div className="card hidden overflow-x-auto md:block">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-sand text-xs uppercase tracking-wider text-stone-500">
            <tr>
              <th className="px-4 py-3 font-medium">Loan</th>
              <th className="px-4 py-3 font-medium">Principal</th>
              <th className="px-4 py-3 font-medium">Outstanding</th>
              <th className="px-4 py-3 font-medium">EMI</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {loans.map((loan) => {
              const name = loan.borrower?.name || 'Borrower';
              return (
                <tr key={loan._id} className="border-b border-sand/70 last:border-0">
                  <td className="px-4 py-3">
                    <Link className="font-medium text-forest underline" to={`/loans/${loan._id}`}>{loan.reference}</Link>
                    <div className="text-xs text-stone-500">{name} · {prettyDate(loan.disbursedAt || loan.approvedAt)}</div>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{pkr(loan.principal)}</td>
                  <td className="px-4 py-3 tabular-nums">{pkr(loan.outstanding)}</td>
                  <td className="px-4 py-3 tabular-nums">{pkr(loan.emi)}</td>
                  <td className="px-4 py-3"><Pill value={loan.status} /></td>
                </tr>
              );
            })}
            {loans.length === 0 && <tr><td className="px-4 py-8 text-stone-500" colSpan={5}>No loans on this desk yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
