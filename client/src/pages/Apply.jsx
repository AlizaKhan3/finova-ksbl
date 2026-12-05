import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { BUSINESS_OPTIONS, TENURES, estimateEmi, pkr } from '../lib/format';
import { Banner, PageHeader } from '../components/Visuals';
import Icon from '../components/Icons';
import { API_BASE } from '../lib/api';
import { WalletLinkFields } from '../components/WalletLink';

const DOC_LABELS = {
  cnic_front: ['CNIC front', 'id'],
  cnic_back: ['CNIC back', 'id'],
  company_registration: ['Company registration', 'doc'],
  ntn_certificate: ['NTN certificate', 'doc'],
  utility_bill: ['Utility bill (last 3 months)', 'bolt'],
  wallet_statement: ['JazzCash / Easypaisa statement', 'wallet'],
  bank_statement: ['Bank statement', 'receipt'],
  business_photo: ['Photo of the business', 'store'],
};
const REQUIRED_DOCS = {
  individual: ['cnic_front', 'cnic_back'],
  sole_proprietor: ['cnic_front', 'cnic_back'],
  registered_company: ['cnic_front', 'company_registration', 'ntn_certificate'],
};
const OPTIONAL_DOCS = ['utility_bill', 'wallet_statement', 'bank_statement', 'business_photo'];
const MAX_MB = 5;
const OK_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

async function uploadDocument(applicationId, type, file) {
  const body = new FormData();
  body.set('file', file);
  body.set('type', type);
  const token = localStorage.getItem('finova_token');
  const response = await fetch(`${API_BASE}/api/applications/${applicationId}/documents`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Upload failed (${response.status}).`);
  }
}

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
  const [files, setFiles] = useState({});
  const [fileError, setFileError] = useState('');

  const applicantType = form.applicantType || 'individual';
  const requiredDocs = REQUIRED_DOCS[applicantType] || REQUIRED_DOCS.individual;
  const missingDocs = requiredDocs.filter((type) => !files[type]);

  function pickFile(type, file) {
    setFileError('');
    if (!file) return;
    if (!OK_TYPES.includes(file.type)) { setFileError(`${DOC_LABELS[type][0]}: use a PDF, JPG or PNG.`); return; }
    if (file.size > MAX_MB * 1024 * 1024) { setFileError(`${DOC_LABELS[type][0]}: file is over ${MAX_MB} MB.`); return; }
    setFiles((current) => ({ ...current, [type]: file }));
  }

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
      const docErrors = [];
      for (const [type, file] of Object.entries(files)) {
        try {
          await uploadDocument(id, type, file);
        } catch (err) {
          docErrors.push(`${DOC_LABELS[type]?.[0] || type}: ${err.message}`);
        }
      }
      const state = {};
      if (walletError) state.walletError = walletError;
      if (docErrors.length) state.docError = docErrors.join(' ');
      navigate(`/applications/${id}`, Object.keys(state).length ? { state } : undefined);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-8" onSubmit={submit} noValidate={false}>
      <PageHeader
        eyebrow="Step 1 of 2 · your file"
        title="New application"
        sub="These are the figures the score actually uses: income, stability, bills, wallet activity, debt and the size of the request. CNIC is kept for the branch file and is never a model input."
      />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-5">
      {error && <Banner tone="error">{error}</Banner>}

      <section className="card space-y-5 p-5 md:p-6">
        <StepTitle n="1" title="The business" />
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

      <section className="card space-y-5 p-5 md:p-6">
        <StepTitle n="2" title="Cash flow" />
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="Monthly income (PKR)" hint="Average take-home from the business, not a salary slip." value={form.monthlyIncome} onChange={(value) => set('monthlyIncome', value)} />
          <NumberField label="Income stability (0–100)" hint="100 means the last few months looked alike." value={form.incomeStability} onChange={(value) => set('incomeStability', value)} />
          <NumberField label="Monthly expenses (PKR)" hint="Household and business costs together." value={form.monthlyExpenses} onChange={(value) => set('monthlyExpenses', value)} />
          <NumberField label="Dependents" value={form.dependents} onChange={(value) => set('dependents', value)} />
          <NumberField label="Existing debt (PKR)" hint="What is still owed to shops, family, or other lenders." value={form.existingDebt} onChange={(value) => set('existingDebt', value)} />
          <NumberField label="Past repayment (0–100)" hint="100 means earlier loans were paid as agreed. Use 50 if there is no history." value={form.pastRepaymentScore} onChange={(value) => set('pastRepaymentScore', value)} />
        </div>
      </section>

      <section className="card space-y-5 p-5 md:p-6">
        <StepTitle n="3" title="Alternative data" />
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

      <section className="card space-y-5 p-5 md:p-6">
        <StepTitle n="4" title="The request" />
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
        <p className="rounded-xl bg-canvas px-4 py-3 text-sm text-ink-muted">
          Estimated installment at 24% APR, before the officer sets the rate: <span className="font-medium text-ink">{pkr(emi)}</span> a month.
        </p>
      </section>

      <section className="card space-y-4 p-5 md:p-6">
        <StepTitle n="5" title="Documents" />
        <p className="-mt-2 text-sm leading-relaxed text-ink-muted">
          An officer cannot propose approval until the required documents are in. PDF, JPG or PNG, up to {MAX_MB} MB each. Files are checked for tampering and reuse; the score itself never reads them.
        </p>
        {fileError && <Banner tone="error">{fileError}</Banner>}
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {[...requiredDocs.map((type) => [type, true]), ...OPTIONAL_DOCS.map((type) => [type, false])].map(([type, required]) => {
            const file = files[type];
            const [label, icon] = DOC_LABELS[type];
            return (
              <li key={type} className="flex flex-wrap items-center gap-3 bg-white px-4 py-3">
                <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${file ? 'bg-good-soft text-good' : 'bg-canvas text-ink-faint'}`}>
                  <Icon name={file ? 'check' : icon} className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    {label}
                    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${required ? 'bg-ink text-white' : 'bg-canvas text-ink-faint'}`}>{required ? 'Required' : 'Optional'}</span>
                  </div>
                  <div className="truncate text-xs text-ink-faint">{file ? `${file.name} · ${(file.size / 1024).toFixed(0)} KB` : 'Not attached yet'}</div>
                </div>
                {file && <button type="button" className="btn-quiet btn-sm" onClick={() => setFiles((current) => { const next = { ...current }; delete next[type]; return next; })}>Remove</button>}
                <label className="btn-ghost btn-sm cursor-pointer">
                  <Icon name="upload" className="h-4 w-4" />{file ? 'Replace' : 'Attach'}
                  <input type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png" aria-label={`Attach ${label}`} onChange={(event) => { pickFile(type, event.target.files?.[0]); event.target.value = ''; }} />
                </label>
              </li>
            );
          })}
        </ul>
      </section>

      {Number(form.businessAgeMonths) < 6 && (
        <Banner tone="warn">This business is under 6 months old. FINOVA is aimed at existing earners, not new startups. You can still submit, and the officer will see the same warning.</Banner>
      )}
      <label className="card flex cursor-pointer items-start gap-3 p-5 text-sm leading-relaxed">
        <input type="checkbox" className="mt-1 h-5 w-5" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
        <span>I agree that FINOVA may score these figures to support a loan decision. Scores support a decision, they do not make one.</span>
      </label>
      {missingDocs.length > 0 && (
        <Banner tone="warn">
          Missing required: {missingDocs.map((type) => DOC_LABELS[type][0]).join(', ')}. You can still submit and upload them from the application page, but approval waits until they are in.
        </Banner>
      )}
      <button className="btn-primary btn-lg w-full sm:w-auto" disabled={busy || !consent} type="submit">
        {busy ? 'Scoring the application…' : 'Submit and score'}
        {!busy && <Icon name="arrowRight" className="h-4 w-4" />}
      </button>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-8">
        <div className="card-dark dot-grid-dark p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-sun">Estimated installment</p>
          <div className="mt-2 font-display text-3xl font-bold tracking-tight tabular-nums">{pkr(emi)}</div>
          <p className="mt-1 text-xs text-white/55">a month for {form.tenureMonths} months at 24% APR. The officer sets the final rate.</p>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-white/[0.06] px-3 py-2"><div className="text-white/50">Request</div><div className="mt-0.5 font-semibold tabular-nums">{pkr(Number(form.loanAmount))}</div></div>
            <div className="rounded-lg bg-white/[0.06] px-3 py-2"><div className="text-white/50">Monthly net</div><div className="mt-0.5 font-semibold tabular-nums">{pkr(Number(form.monthlyIncome) - Number(form.monthlyExpenses))}</div></div>
          </div>
        </div>
        <div className="card p-5">
          <p className="text-sm font-semibold">What happens next</p>
          <ol className="mt-3 space-y-3 text-sm text-ink-muted">
            {['The model scores your file in seconds, with reasons in English and Urdu.', 'You see a path to approval: small changes that raise the score.', 'An officer reviews your documents and proposes a decision.', 'A manager approves. A person always makes the final call.'].map((text, index) => (
              <li key={text} className="flex gap-3"><span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sun-soft font-mono text-[10px] font-semibold text-sun-ink">{index + 1}</span>{text}</li>
            ))}
          </ol>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-sm"><span className="font-semibold">Documents</span><span className="text-ink-muted">{requiredDocs.length - missingDocs.length}/{requiredDocs.length} required</span></div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink/[0.06]"><div className="h-full rounded-full bg-good transition-all" style={{ width: `${((requiredDocs.length - missingDocs.length) / requiredDocs.length) * 100}%` }} /></div>
        </div>
      </aside>
      </div>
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

function StepTitle({ n, title }) {
  return (
    <h2 className="flex items-center gap-3 font-display text-lg font-semibold tracking-tight">
      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-ink font-mono text-xs text-sun">{String(n).padStart(2, '0')}</span>
      {title}
    </h2>
  );
}
