import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { TENURES } from '../lib/format';
import { Banner, Factors, Pill, ScoreRing } from '../components/Visuals';

const START = {
  monthlyIncome: 52000,
  incomeStability: 58,
  monthlyExpenses: 34000,
  mobileWalletTransactions: 20,
  mobileWalletVolume: 48000,
  utilityOnTimeRate: 71,
  existingDebt: 18000,
  pastRepaymentScore: 63,
  dependents: 3,
  businessAgeMonths: 18,
  loanAmount: 110000,
  tenureMonths: 12,
  businessType: 'transport',
};

function fromApplication(app) {
  return {
    monthlyIncome: app.monthlyIncome,
    incomeStability: app.incomeStability,
    monthlyExpenses: app.monthlyExpenses,
    mobileWalletTransactions: app.mobileWalletTransactions,
    mobileWalletVolume: app.mobileWalletVolume,
    utilityOnTimeRate: app.utilityOnTimeRate,
    existingDebt: app.existingDebt,
    pastRepaymentScore: app.pastRepaymentScore,
    dependents: app.dependents,
    businessAgeMonths: app.businessAgeMonths,
    loanAmount: app.loanAmount,
    tenureMonths: app.tenureMonths,
    businessType: app.businessType,
  };
}

export default function WhatIf() {
  const { user } = useAuth();
  const [form, setForm] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [filed, setFiled] = useState(null);
  const [filedScore, setFiledScore] = useState(null);

  useEffect(() => {
    if (!user) return;
    if (user.role === 'borrower') {
      api('/api/applications')
        .then((data) => {
          const own = data.applications?.[0];
          if (own) {
            const next = fromApplication(own);
            setFiled(next);
            setForm(next);
            setFiledScore(null);
            setNote('These sliders start from your own file. Nothing you move is saved.');
          } else {
            setFiled(START);
            setForm({ ...START });
            setFiledScore(null);
            setNote('You have no file yet. This is a sample, not another borrower.');
          }
        })
        .catch((err) => setError(err.message));
      return;
    }
    const saved = sessionStorage.getItem('finova-whatif');
    if (saved) {
      try {
        const next = { ...START, ...JSON.parse(saved) };
        setFiled(next);
        setForm(next);
        setFiledScore(null);
        setNote('Starting from the last application you opened. Nothing is saved.');
        return;
      } catch { /* use the sample */ }
    }
    setFiled(START);
    setForm({ ...START });
    setFiledScore(null);
    setNote('Sample file for the desk. It is not tied to a borrower account, and nothing is saved.');
  }, [user]);

  useEffect(() => {
    if (!form) return;
    const handle = setTimeout(() => {
      api('/api/what-if', { method: 'POST', body: form })
        .then((data) => {
          setResult(data.result);
          if (filed && JSON.stringify(form) === JSON.stringify(filed)) setFiledScore(data.result.score);
          setError('');
        })
        .catch((err) => setError(err.message));
    }, 220);
    return () => clearTimeout(handle);
  }, [form, filed]);

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Live model</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold md:text-4xl">What-if</h1>
        <p className="mt-2 max-w-2xl text-sm text-stone-600">{note || 'Move a slider. FINOVA rescores with the logistic regression.'}</p>
        {filed && (
          <button type="button" className="btn-ghost mt-3" onClick={() => setForm({ ...filed })}>Reset to filed values</button>
        )}
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {!form && <p className="text-sm text-stone-500">Loading your figures…</p>}
      {form && result && (
        <div className="sticky top-0 z-10 -mx-4 flex items-baseline justify-between border-b border-[#e6e2da] bg-[#f7f6f3]/95 px-4 py-3 backdrop-blur lg:hidden">
          <span className="font-display text-4xl font-extrabold tracking-tight">{result.score}</span>
          <span className="text-sm font-semibold">{result.riskBand} risk · {filedScore == null ? '' : `${result.score - filedScore > 0 ? '+' : ''}${result.score - filedScore} vs filed`}</span>
        </div>
      )}
      {form && (
      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="card space-y-5 p-5">
          <Slider label="Utility bills on time" min={0} max={100} step={1} value={form.utilityOnTimeRate} suffix="%" onChange={(value) => set('utilityOnTimeRate', value)} />
          <Slider label="Income stability" min={0} max={100} step={1} value={form.incomeStability} onChange={(value) => set('incomeStability', value)} />
          <Slider label="Past repayment" min={0} max={100} step={1} value={form.pastRepaymentScore} onChange={(value) => set('pastRepaymentScore', value)} />
          <Slider label="Monthly expenses" min={0} max={120000} step={1000} value={form.monthlyExpenses} suffix=" PKR" onChange={(value) => set('monthlyExpenses', value)} />
          <Slider label="Existing debt" min={0} max={80000} step={1000} value={form.existingDebt} suffix=" PKR" onChange={(value) => set('existingDebt', value)} />
          <Slider label="Loan amount" min={5000} max={200000} step={5000} value={form.loanAmount} suffix=" PKR" onChange={(value) => set('loanAmount', value)} />
          <Slider label="Wallet transfers / month" min={0} max={80} step={1} value={form.mobileWalletTransactions} onChange={(value) => set('mobileWalletTransactions', value)} />
          <label className="block">
            <span className="label">Tenure</span>
            <select className="field" value={form.tenureMonths} onChange={(event) => set('tenureMonths', Number(event.target.value))}>
              {TENURES.map((months) => <option key={months} value={months}>{months} months</option>)}
            </select>
          </label>
        </section>
        <section className="card hidden p-5 lg:block">
          {result ? (
            <>
              <div className="flex items-center gap-4">
                <ScoreRing score={result.score} band={result.riskBand} />
                <div>
                  <Pill value={result.riskBand} />
                  <p className="mt-2 text-sm font-semibold">Recommendation: {result.recommendation}</p>
                  <p className="mt-1 text-xs text-stone-500">
                    Not saved. {filedScore == null ? '' : `Diff from filed score: ${result.score - filedScore > 0 ? '+' : ''}${result.score - filedScore}.`}
                    Model {result.modelVersion}. Trained on synthetic data. Scores support a decision, they do not make one.
                  </p>
                </div>
              </div>
              <div className="mt-4"><Factors factors={(result.factors || []).slice(0, 5)} /></div>
            </>
          ) : (
            <p className="text-sm text-stone-500">Scoring…</p>
          )}
        </section>
      </div>
      )}
      {form && result && (
        <div className="lg:hidden">
          <Factors factors={(result.factors || []).slice(0, 4)} />
        </div>
      )}
    </div>
  );
}

function Slider({ label, min, max, step, value, suffix = '', onChange }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-sm font-medium">
        <span>{label}</span>
        <span className="tabular-nums text-stone-500">{Number(value).toLocaleString('en-PK')}{suffix}</span>
      </span>
      <input
        className="mt-2 w-full accent-forest"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}
