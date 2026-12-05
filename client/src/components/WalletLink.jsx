import { useState } from 'react';
import { api } from '../lib/api';
import { pkr } from '../lib/format';
import { Banner } from './Visuals';

export const WALLET_PROVIDERS = [
  ['jazzcash', 'JazzCash'],
  ['easypaisa', 'Easypaisa'],
  ['sadapay', 'SadaPay'],
  ['nayapay', 'NayaPay'],
];

const PROVIDER_LABEL = Object.fromEntries(WALLET_PROVIDERS);

export function WalletLinkFields({ provider, number, onProvider, onNumber }) {
  return (
    <section className="card space-y-4 p-5">
      <p className="eyebrow">Simulated wallet link (demo)</p>
      <h2 className="font-display text-2xl">Link mobile wallet</h2>
      <p className="text-sm leading-relaxed text-stone-600">
        Simulated wallet link (demo). Choose a provider and a wallet number. FINOVA stores the provider, the last four digits, and a hash. The number itself is not saved, and no money moves.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="label">Provider</span>
          <select className="field" value={provider} onChange={(event) => onProvider(event.target.value)}>
            <option value="">Leave unlinked</option>
            {WALLET_PROVIDERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>
          <span className="label">Wallet number</span>
          <input
            className="field"
            inputMode="numeric"
            autoComplete="off"
            placeholder="03XXXXXXXXX"
            value={number}
            onChange={(event) => onNumber(event.target.value)}
          />
          <span className="hint">11 digits starting with 03. Used once to build a synthetic 90-day summary.</span>
        </label>
      </div>
    </section>
  );
}

export function WalletSummaryCard({ link }) {
  if (!link) return null;
  const summary = link.summary || {};
  return (
    <section className="card p-5">
      <p className="eyebrow">Simulated wallet link (demo)</p>
      <h2 className="mt-1 font-display text-2xl">Wallet summary</h2>
      <p className="mt-2 text-sm text-stone-600">
        {PROVIDER_LABEL[link.provider] || link.provider} · {link.masked}. Simulated wallet link (demo). The raw number is not stored.
        The 90-day summary filled wallet transfers and volume, marked those indicators verified, and is the wallet-implied income signal in triangulation (volume / 1.6, calibration to be validated). It does not approve the loan.
      </p>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        {[
          ['Monthly transfers', summary.monthlyTransactionCount],
          ['Monthly volume', pkr(summary.monthlyVolume)],
          ['Average inflow', pkr(summary.averageInflow)],
          ['Average outflow', pkr(summary.averageOutflow)],
          ['Regularity', summary.regularity == null ? '—' : `${summary.regularity} / 100`],
          ['Window', summary.windowDays ? `${summary.windowDays} days` : '90 days'],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs uppercase tracking-wider text-stone-500">{label}</dt>
            <dd className="mt-0.5 font-medium">{value ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function WalletLinkPanel({ applicationId, walletLink, onLinked }) {
  const [provider, setProvider] = useState('jazzcash');
  const [number, setNumber] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (walletLink?.hmac || walletLink?.masked) {
    return <WalletSummaryCard link={walletLink} />;
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api(`/api/applications/${applicationId}/wallet-link`, {
        method: 'POST',
        body: { provider, walletNumber: number },
      });
      setNumber('');
      onLinked?.(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card space-y-4 p-5" onSubmit={submit}>
      <p className="eyebrow">Simulated wallet link (demo)</p>
      <h2 className="font-display text-2xl">Link mobile wallet</h2>
      <p className="text-sm leading-relaxed text-stone-600">
        Simulated wallet link (demo). A mock provider returns a synthetic 90-day summary from a hash of the number. Nothing touches JazzCash, Easypaisa, SadaPay, or NayaPay, and no money moves.
      </p>
      {error && <Banner tone="error">{error}</Banner>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="label">Provider</span>
          <select className="field" value={provider} onChange={(event) => setProvider(event.target.value)}>
            {WALLET_PROVIDERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>
          <span className="label">Wallet number</span>
          <input
            className="field"
            inputMode="numeric"
            autoComplete="off"
            placeholder="03XXXXXXXXX"
            value={number}
            onChange={(event) => setNumber(event.target.value)}
            required
          />
        </label>
      </div>
      <button className="btn-primary" type="submit" disabled={busy}>
        {busy ? 'Linking…' : 'Link mobile wallet'}
      </button>
    </form>
  );
}
