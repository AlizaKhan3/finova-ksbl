import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { businessLabel, pkr, prettyDate } from '../lib/format';
import { Banner, Factors, Pill, ScoreNote, ScoreRing } from '../components/Visuals';
import PathToApproval from '../components/PathToApproval';
import { AffordabilityCard, EvidencePanel, ExpansionCard } from '../components/BankFigures';
import DocumentsPanel from '../components/DocumentsPanel';
import { WalletLinkPanel } from '../components/WalletLink';

export default function ApplicationDetail() {
  const { id } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const [bundle, setBundle] = useState(null);
  const [error, setError] = useState('');
  const [urdu, setUrdu] = useState(false);
  const [notes, setNotes] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [rate, setRate] = useState(24);
  const [busy, setBusy] = useState('');
  const [makerChecker, setMakerChecker] = useState(false);

  async function load() {
    const data = await api(`/api/applications/${id}`);
    setBundle(data);
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
    api('/api/health').then((health) => setMakerChecker(Boolean(health.flags?.makerChecker))).catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!bundle?.application) return;
    const app = bundle.application;
    sessionStorage.setItem('finova-whatif', JSON.stringify({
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
    }));
  }, [bundle]);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!bundle) return <p className="text-sm text-ink-muted">Loading the application…</p>;

  const { application: app, loan, audits } = bundle;
  const staff = user.role === 'loan_officer' || user.role === 'manager' || user.role === 'admin';
  const ai = app.ai || {};
  const explanation = ai.explanation || {};

  async function decide(outcome, disburseNow) {
    setBusy(outcome + (disburseNow ? '-disburse' : ''));
    setError('');
    try {
      const data = await api(`/api/applications/${id}/decision`, {
        method: 'POST',
        body: { outcome, notes, annualInterestRate: Number(rate), disburseNow, overrideReason },
      });
      setBundle(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-ink-muted">{app.reference}</div>
          <h1 className="page-title">{app.applicantName}</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {businessLabel(app.businessType)} · {app.city} · {pkr(app.loanAmount)} over {app.tenureMonths} months
          </p>
        </div>
        <Pill value={app.status} />
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {location.state?.walletError && <Banner tone="error">{location.state.walletError}</Banner>}
      {location.state?.docError && <Banner tone="error">Some documents did not upload: {location.state.docError} Upload them again in the Documents panel below.</Banner>}

      <section className="card grid gap-6 p-5 md:grid-cols-[auto_1fr]">
        <ScoreRing score={ai.score} band={ai.riskBand} />
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {ai.riskBand && <Pill value={ai.riskBand} />}
            <span className="text-sm font-medium">Recommendation: {ai.recommendation || '—'}</span>
          </div>
          <p className="mt-2 text-sm text-ink-muted">
            Estimated chance of satisfactory repayment: {ai.probabilityGood != null ? `${Math.round(ai.probabilityGood * 100)}%` : '—'}.
            Higher scores are safer. A loan officer makes the final decision. Gender, religion, ethnicity, and city are not model inputs.
          </p>
          <ScoreNote ai={ai} />
          {app.businessAgeMonths < 6 && (
            <p className="mt-2 text-sm text-clay">This business is under 6 months old. That is outside the usual FINOVA book. Treat the score with extra caution.</p>
          )}
          {ai.dataConfidence && (
            <p className="mt-2 text-sm font-semibold">
              Data confidence {ai.dataConfidence.percent}%
              {ai.dataConfidence.sufficient ? '' : ' · further verification required'}
            </p>
          )}
          <p className="mt-2 text-xs text-ink-muted">
            Model {ai.modelVersion || '—'} · model recommendation {ai.modelRecommendation || ai.recommendation} · explanation {explanation.source || '—'}
            {explanation.provider ? ` · ${explanation.provider}` : ''}
            {explanation.note ? ` · ${explanation.note}` : ''}
          </p>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="section-title">{user.role === 'borrower' ? 'What this score means' : 'For the borrower'}</h2>
            <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setUrdu((value) => !value)}>
              {urdu ? 'English' : 'اردو'}
            </button>
          </div>
          <p className="mt-3 text-sm leading-relaxed" dir={urdu ? 'rtl' : 'ltr'}>
            {urdu ? explanation.borrowerUrdu : explanation.borrower}
          </p>
        </article>
        {staff && (
          <article className="card p-5">
            <h2 className="section-title">For the loan officer</h2>
            <p className="mt-3 text-sm leading-relaxed">{explanation.lender}</p>
          </article>
        )}
      </section>

      <AffordabilityCard affordability={ai.affordability} />
      <ExpansionCard expansion={ai.expansion} />
      <EvidencePanel
        application={app}
        staff={staff}
        onUpdated={(data) => setBundle((current) => ({ ...current, application: data.application, audits: data.audits || current.audits }))}
      />

      <PathToApproval path={ai.pathToApproval} />

      <section className="card p-5">
        <h2 className="section-title">Why the score moved</h2>
        <p className="mt-1 text-sm text-ink-muted">Each bar is that field’s share of the model’s explanation. Green supports repayment. Red raises risk.</p>
        <div className="mt-4"><Factors factors={ai.factors} /></div>
      </section>

      <section className="card p-5">
        <h2 className="section-title">Figures on the file</h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          {[
            ['Loan amount', pkr(app.loanAmount)],
            ['Purpose', app.purpose],
            ['Monthly income', pkr(app.monthlyIncome)],
            ['Income stability', `${app.incomeStability} / 100`],
            ['Monthly expenses', pkr(app.monthlyExpenses)],
            ['Wallet transfers', app.mobileWalletTransactions],
            ['Wallet volume', pkr(app.mobileWalletVolume)],
            ['Utility bills on time', `${app.utilityOnTimeRate}%`],
            ['Existing debt', pkr(app.existingDebt)],
            ['Past repayment', `${app.pastRepaymentScore} / 100`],
            ['Dependents', app.dependents],
            ['Time in business', `${app.businessAgeMonths} months`],
            ['Phone', app.phone],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs uppercase tracking-wider text-ink-muted">{label}</dt>
              <dd className="mt-0.5">{value || '—'}</dd>
            </div>
          ))}
        </dl>
      </section>

      {app.decision?.outcome && (
        <section className="card p-5">
          <h2 className="section-title">Decision</h2>
          <p className="mt-2 text-sm">
            {app.decision.outcome === 'approved' ? 'Approved' : 'Rejected'} on {prettyDate(app.decision.decidedAt)}
            {app.decision.officer?.name ? ` by ${app.decision.officer.name}` : ''}.
            {app.decision.annualInterestRate != null ? ` Rate ${app.decision.annualInterestRate}% APR.` : ''}
          </p>
          {app.decision.notes && <p className="mt-2 text-sm leading-relaxed text-ink-muted">{app.decision.notes}</p>}
          {loan && <Link className="mt-3 inline-block text-sm link" to={`/loans/${loan._id}`}>Open the repayment schedule</Link>}
        </section>
      )}

      {staff && app.status === 'pending_approval' && (
        <Banner>This file is waiting for a checker. The officer’s recommendation is not a decision until someone else approves it.</Banner>
      )}

      {staff && (app.status === 'submitted' || app.status === 'under_review') && (
        <section className="card space-y-4 p-5">
          <h2 className="section-title">Officer decision</h2>
          <label className="block max-w-xs">
            <span className="label">Annual interest rate (%)</span>
            <input className="field" type="number" min="0" max="48" step="0.5" value={rate} onChange={(event) => setRate(event.target.value)} />
          </label>
          {staff && (
            <button className="btn-ghost" type="button" onClick={async () => {
              setBusy('rescore');
              setError('');
              try {
                const data = await api(`/api/applications/${id}/rescore`, { method: 'POST', body: {} });
                setBundle((current) => ({ ...current, application: data.application }));
              } catch (err) {
                setError(err.message);
              } finally {
                setBusy('');
              }
            }}>Rescore</button>
          )}
          {(ai.recommendation === 'Decline' || ai.recommendation === 'Further verification required' || ai.modelRecommendation === 'Decline') && (
            <label className="block">
              <span className="label">Override reason</span>
              <textarea className="field min-h-20" value={overrideReason} onChange={(event) => setOverrideReason(event.target.value)} placeholder="Required if you approve against Decline or further verification." />
            </label>
          )}
          <label className="block">
            <span className="label">Notes</span>
            <textarea className="field min-h-24" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="What did the visit confirm?" />
            <span className="hint">Required when rejecting.</span>
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button className="btn-primary w-full sm:w-auto" type="button" disabled={!!busy} onClick={() => decide('approved', true)}>
              {busy === 'approved-disburse' ? 'Saving…' : (makerChecker ? 'Submit for approval' : 'Approve and disburse')}
            </button>
            <button className="btn-ghost" type="button" disabled={!!busy} onClick={() => decide('approved', false)}>Approve only</button>
            <button className="btn-danger" type="button" disabled={!!busy} onClick={() => decide('rejected', false)}>Reject</button>
          </div>
        </section>
      )}

      {ai.pillars && (
        <section className="card p-5">
          <p className="eyebrow">Pillars</p>
          <h2 className="mt-1 section-title">How the file reads, beside the model</h2>
          <p className="mt-2 text-sm text-ink-muted">Display only. The 300–900 score is still the model. {ai.triangulation?.note}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {ai.pillars.map((pillar) => (
              <div key={pillar.name} className="rounded-2xl border border-[#ebebe8] px-3 py-3">
                <div className="text-xs uppercase tracking-wider text-ink-muted">{pillar.name} · {pillar.weight}%</div>
                <div className="section-title">{pillar.score}</div>
              </div>
            ))}
          </div>
          {ai.triangulation && (
            <p className="mt-3 text-sm">
              Stated income versus placeholder bill and wallet signals: consistency {ai.triangulation.consistency}.
              {ai.triangulation.flag ? ' CONSISTENCY_FLAG — review, do not auto-decline.' : ' No consistency flag.'}
              {' '}Calibration: {ai.triangulation.calibration}.
            </p>
          )}
          {ai.confidenceBreakdown && (
            <p className="mt-2 text-sm text-ink-muted">
              Spec-weight confidence {ai.confidenceBreakdown.percent}% ({ai.confidenceBreakdown.band}). {ai.confidenceBreakdown.note}
            </p>
          )}
        </section>
      )}

      <WalletLinkPanel
        applicationId={app._id}
        walletLink={app.walletLink}
        onLinked={(data) => setBundle((current) => ({ ...current, application: data.application, audits: data.audits || current.audits }))}
      />

      <DocumentsPanel applicationId={app._id} staff={staff} />

      <section className="card p-5">
        <h2 className="section-title">Anchors</h2>
        <p className="mt-1 text-sm text-ink-muted">Verify rebuilds the hash from the live record and compares it with what was stored.</p>
        <ul className="mt-4 space-y-3">
          {(audits || []).map((event) => (
            <AuditRow key={event._id} event={event} staff={staff} onDone={() => load().catch((err) => setError(err.message))} />
          ))}
          {(audits || []).length === 0 && <li className="text-sm text-ink-muted">No anchors yet.</li>}
        </ul>
      </section>
    </div>
  );
}

function AuditRow({ event, staff, onDone }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(path) {
    setBusy(true);
    setError('');
    try {
      const data = await api(`/api/audit/${event._id}/${path}`, { method: 'POST' });
      setResult(data.result);
      if (path !== 'verify') await onDone?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-xl border border-line px-3 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{event.eventType.replaceAll('_', ' ')}</span>
        <Pill value={event.mode}>{event.mode === 'solana' ? 'Solana devnet' : 'Local anchor'}</Pill>
        {result && <Pill value={result.status}>{result.status}</Pill>}
      </div>
      <p className="mt-1 break-all font-mono text-[11px] text-ink-muted">{event.hash}</p>
      {result && <p className="mt-2 text-sm">{result.summary}</p>}
      {result?.explorerUrl && <a className="mt-1 inline-block text-sm link" href={result.explorerUrl} target="_blank" rel="noreferrer">Open on Solana explorer</a>}
      {error && <p className="mt-2 text-sm text-clay">{error}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <button className="btn-ghost px-3 py-1.5" type="button" disabled={busy} onClick={() => run('verify')}>Verify</button>
        {staff && event.eventType === 'application_submitted' && (
          <>
            <button className="btn-ghost px-3 py-1.5" type="button" disabled={busy} onClick={() => {
              if (window.confirm('Add PKR 500 to the stored loan amount without updating the anchor? You can restore it.')) run('demo-tamper');
            }}>Tamper test</button>
            <button className="btn-ghost px-3 py-1.5" type="button" disabled={busy} onClick={() => run('demo-restore')}>Restore record</button>
          </>
        )}
      </div>
    </li>
  );
}
