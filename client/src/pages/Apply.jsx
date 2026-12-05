import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { BUSINESS_OPTIONS, TENURES, estimateEmi, pkr } from '../lib/format';
import { Banner } from '../components/Visuals';
import { WalletLinkFields } from '../components/WalletLink';

const EMPTY = {
  businessType: 'tailoring',
  businessAgeMonths: 24,
  monthlyIncome: 60000,
  incomeStability: 70,
  monthlyExpenses: 35000,
  mobileWalletTransactions: 20,
  mobileWalletVolume: 50000,
  utilityOnTimeRate: 80,
  existingDebt: 10000,
  pastRepaymentScore: 70,
  dependents: 2,
  loanAmount: 80000,
  tenureMonths: 12,
  purpose: '',
  cnic: '',
};

export default function Apply() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ ...EMPTY, phone: user.phone || '', city: user.city || '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [walletProvider, setWalletProvider] = useState('');
  const [walletNumber, setWalletNumber] = useState('');

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const emi = estimateEmi(Number(form.loanAmount), 24, Number(form.tenureMonths));

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = {
        ...form,
        businessAgeMonths: Number(form.businessAgeMonths),
        monthlyIncome: Number(form.monthlyIncome),
        incomeStability: Number(form.incomeStability),
        monthlyExpenses: Number(form.monthlyExpenses),
        mobileWalletTransactions: Number(form.mobileWalletTransactions),
        mobileWalletVolume: Number(form.mobileWalletVolume),
        utilityOnTimeRate: Number(form.utilityOnTimeRate),
        existingDebt: Number(form.existingDebt),
        pastRepaymentScore: Number(form.pastRepaymentScore),
        dependents: Number(form.dependents),
        loanAmount: Number(form.loanAmount),
        tenureMonths: Number(form.tenureMonths),
      };
      if (!consent) throw new Error('consentAt is required before scoring.');
      const linking = Boolean(walletProvider || walletNumber.trim());
      if (linking && (!walletProvider || !walletNumber.trim())) {
        throw new Error('Choose a wallet provider and enter the wallet number, or leave both blank.');
      }
      const data = await api('/api/applications', { method: 'POST', body: { ...body, consentAt: new Date().toISOString() } });
      const id = data.application._id;
      let walletError = '';
      if (linking) {
        try {
          await api(`/api/applications/${id}/wallet-link`, {
            method: 'POST',
            body: { provider: walletProvider, walletNumber },
          });
        } catch (err) {
          walletError = err.message;
        }
        setWalletNumber('');
      }
      navigate(`/applications/${id}`, walletError ? { state: { walletError } } : undefined);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="mx-auto max-w-3xl space-y-6" onSubmit={submit}>
      <div>
        <h1 className="font-display text-3xl md:text-4xl">New application</h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          These are the figures the score actually uses: income, stability, bills, wallet activity, debt, and the size of the request. CNIC is stored for the branch file and is not a model input.
        </p>
      </div>
      {error && <Banner tone="error">{error}</Banner>}

      <section className="card space-y-4 p-5">
        <h2 className="font-display text-2xl">The business</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="label">Phone</span>
            <input className="field" value={form.phone} onChange={(event) => set('phone', event.target.value)} required />
          </label>
          <label>
            <span className="label">City</span>
            <input className="field" value={form.city} onChange={(event) => set('city', event.target.value)} required />
          </label>
          <label>
            <span className="label">Applicant type</span>
            <select className="field" value={form.applicantType || 'individual'} onChange={(event) => set('applicantType', event.target.value)}>
              <option value="individual">Individual</option>
              <option value="sole_proprietor">Sole proprietor</option>
              <option value="registered_company">Registered company</option>
            </select>
          </label>
          <label>
            <span className="label">Business</span>
            <select className="field" value={form.businessType} onChange={(event) => set('businessType', event.target.value)}>
              {BUSINESS_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <NumberField label="Months in business" hint="How long this activity has been earning." value={form.businessAgeMonths} onChange={(value) => set('businessAgeMonths', value)} />
          <label className="sm:col-span-2">
            <span className="label">CNIC</span>
            <input className="field" placeholder="42101-1234567-1" value={form.cnic} onChange={(event) => set('cnic', event.target.value)} />
            <span className="hint">Optional. Not sent to the scoring model.</span>
          </label>
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-display text-2xl">Cash flow</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="Monthly income (PKR)" hint="Average take-home from the business, not a salary slip." value={form.monthlyIncome} onChange={(value) => set('monthlyIncome', value)} />
          <NumberField label="Income stability (0–100)" hint="100 means the last few months looked alike." value={form.incomeStability} onChange={(value) => set('incomeStability', value)} />
          <NumberField label="Monthly expenses (PKR)" hint="Household and business costs together." value={form.monthlyExpenses} onChange={(value) => set('monthlyExpenses', value)} />
          <NumberField label="Dependents" value={form.dependents} onChange={(value) => set('dependents', value)} />
          <NumberField label="Existing debt (PKR)" hint="What is still owed to shops, family, or other lenders." value={form.existingDebt} onChange={(value) => set('existingDebt', value)} />
          <NumberField label="Past repayment (0–100)" hint="100 means earlier loans were paid as agreed. Use 50 if there is no history." value={form.pastRepaymentScore} onChange={(value) => set('pastRepaymentScore', value)} />
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-display text-2xl">Alternative data</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="Wallet transfers per month" hint="JazzCash, Easypaisa, or similar. Count, not a screenshot." value={form.mobileWalletTransactions} onChange={(value) => set('mobileWalletTransactions', value)} />
          <NumberField label="Wallet volume per month (PKR)" value={form.mobileWalletVolume} onChange={(value) => set('mobileWalletVolume', value)} />
          <NumberField label="Utility bills on time (%)" hint="Share of recent electricity or gas bills paid by the due date." value={form.utilityOnTimeRate} onChange={(value) => set('utilityOnTimeRate', value)} />
        </div>
      </section>

      <WalletLinkFields
        provider={walletProvider}
        number={walletNumber}
        onProvider={setWalletProvider}
        onNumber={setWalletNumber}
      />

      <section className="card space-y-4 p-5">
        <h2 className="font-display text-2xl">The request</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="Loan amount (PKR)" value={form.loanAmount} onChange={(value) => set('loanAmount', value)} />
          <label>
            <span className="label">Tenure</span>
            <select className="field" value={form.tenureMonths} onChange={(event) => set('tenureMonths', Number(event.target.value))}>
              {TENURES.map((months) => <option key={months} value={months}>{months} months</option>)}
            </select>
          </label>
          <label className="sm:col-span-2">
            <span className="label">What will the money do?</span>
            <textarea className="field min-h-24" value={form.purpose} onChange={(event) => set('purpose', event.target.value)} required />
          </label>
        </div>
        <p className="text-sm text-stone-600">
          Estimated installment at 24% APR, before the officer sets the rate: <span className="font-medium text-ink">{pkr(emi)}</span> a month.
        </p>
      </section>

      {Number(form.businessAgeMonths) < 6 && (
        <Banner tone="warn">This business is under 6 months old. FINOVA is aimed at existing earners, not new startups. You can still submit, and the officer will see the same warning.</Banner>
      )}
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 h-5 w-5" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
        <span>I agree that FINOVA may score these figures to support a loan decision. Scores support a decision, they do not make one.</span>
      </label>
      <button className="btn-primary w-full sm:w-auto" disabled={busy || !consent} type="submit">
        {busy ? 'Scoring the application…' : 'Submit and score'}
      </button>
    </form>
  );
}

function NumberField({ label, hint, value, onChange }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input className="field" type="number" min="0" value={value} onChange={(event) => onChange(event.target.value)} required />
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}
