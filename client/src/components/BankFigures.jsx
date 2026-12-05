import { useState } from 'react';
import { api } from '../lib/api';
import { pkr } from '../lib/format';

const SOURCES = [
  ['bank_statement', 'Bank statement'],
  ['mobile_wallet', 'JazzCash / Easypaisa'],
  ['pos_qr', 'POS / QR records'],
  ['utility_bills', 'Utility bills'],
  ['supplier_invoices', 'Supplier invoices'],
  ['cnic_check', 'CNIC check'],
];

const LABELS = {
  monthlyRevenue: 'Business revenue',
  businessExpenses: 'Business expenses',
  householdExpenses: 'Household expenses',
  existingMonthlyInstallments: 'Existing installments',
  mobileWalletTransactions: 'Wallet transfers',
  mobileWalletVolume: 'Wallet volume',
  utilityOnTimeRate: 'Utility bills',
  existingDebt: 'Existing debt',
  pastRepaymentScore: 'Past repayment',
  businessAgeMonths: 'Time in business',
};

export function AffordabilityCard({ affordability }) {
  if (!affordability) return null;
  const tone = affordability.band === 'comfortable' ? 'border-emerald-200 bg-emerald-50' : affordability.band === 'high_risk' ? 'border-rose-200 bg-rose-50' : 'border-amber-200 bg-amber-50';
  return (
    <section className={`rounded-3xl border p-5 ${tone}`}>
      <p className="eyebrow">Affordability</p>
      <h2 className="mt-1 section-title font-extrabold">{affordability.headline}</h2>
      <p className="mt-2 text-sm text-ink-muted">
        Policy: under {affordability.highRiskBelow} is high risk, {affordability.highRiskBelow}–{affordability.comfortableAbove} is review, above {affordability.comfortableAbove} is comfortable.
        This file is <span className="font-semibold">{affordability.recommendation}</span> on affordability. Low DSCR never auto-rejects; a person decides.
      </p>
      {affordability.suggestion && (
        <p className="mt-3 rounded-xl border border-bad/20 bg-white px-4 py-3 text-sm font-medium text-bad-ink">
          <span className="font-mono text-[11px] uppercase tracking-wider">DSCR high risk · </span>{affordability.suggestion}
        </p>
      )}
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <Item label="Cash flow before debt" value={pkr(affordability.operatingCashFlow)} />
        <Item label="After existing installments" value={pkr(affordability.netCashFlow)} />
        <Item label="Proposed EMI" value={`${pkr(affordability.proposedEmi)} / month`} />
        <Item label="All loan payments" value={`${pkr(affordability.totalLoanPayments)} / month`} />
        <Item label="Max EMI at the comfortable line" value={`${pkr(affordability.maxAffordableEmi)} / month`} />
        <Item label="Max loan at that EMI" value={pkr(affordability.maxAffordableLoan)} />
      </dl>
    </section>
  );
}

export function ExpansionCard({ expansion }) {
  if (!expansion) return null;
  return (
    <section className="card p-5">
      <p className="eyebrow">Expansion feasibility</p>
      <h2 className="mt-1 section-title font-extrabold">{expansion.headline}</h2>
      <p className="mt-2 text-sm text-ink-muted">
        Projected revenue is cut by {Math.round(expansion.haircut * 100)}%. Blended cash flow keeps {Math.round(expansion.provenWeight * 100)}% of the weight on proven takings.
      </p>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <Item label="Conservative monthly revenue" value={pkr(expansion.conservativeRevenue)} />
        <Item label="Rent, salaries, utilities" value={pkr(expansion.expansionCosts)} />
        <Item label="Surplus after the haircut" value={pkr(expansion.monthlySurplus)} />
        <Item label="Break-even" value={expansion.breakEvenMonths == null ? 'Does not break even' : `${expansion.breakEvenMonths} months`} />
        <Item label="Proven operating cash flow" value={pkr(expansion.provenOperatingCashFlow)} />
        <Item label="Blended DSCR" value={expansion.blendedDscr ?? '—'} />
      </dl>
    </section>
  );
}

export function EvidencePanel({ application, staff, onUpdated }) {
  const evidence = application.evidence || {};
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const rows = Object.keys(LABELS).filter((field) => evidence[field]);
  if (!rows.length) return null;

  async function verify(field, source) {
    setBusy(field);
    setError('');
    try {
      const data = await api(`/api/applications/${application._id}/evidence`, {
        method: 'POST',
        body: { field, source, note: `Marked verified from ${source.replaceAll('_', ' ')}.` },
      });
      onUpdated(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="card p-5">
      <p className="eyebrow">Evidence</p>
      <h2 className="mt-1 section-title">Verified or self-declared</h2>
      <p className="mt-2 text-sm text-ink-muted">Marking a figure verified writes a hash of what was checked and when. Unverified figures lower the confidence next to the score.</p>
      {error && <p className="mt-2 text-sm text-clay">{error}</p>}
      <ul className="mt-4 divide-y divide-[#ebebe8]">
        {rows.map((field) => {
          const row = evidence[field];
          const verified = row.status === 'verified';
          return (
            <li key={field} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-sm font-semibold">{LABELS[field]}</div>
                <div className="text-xs text-ink-muted">{verified ? `Verified · ${row.source?.replaceAll('_', ' ')}` : 'Self-declared'}</div>
              </div>
              {staff && !verified && (
                <select
                  className="field sm:max-w-xs"
                  defaultValue=""
                  disabled={busy === field}
                  onChange={(event) => {
                    if (event.target.value) verify(field, event.target.value);
                  }}
                >
                  <option value="">Mark verified via…</option>
                  {SOURCES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Item({ label, value }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-ink-muted">{label}</dt>
      <dd className="mt-0.5 font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
