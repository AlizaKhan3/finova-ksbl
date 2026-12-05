import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Pill } from '../components/Visuals';

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:4318';

export default function PublicVerify() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || 'FIN-1002');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event?.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API}/api/public/verify?q=${encodeURIComponent(q.trim())}`);
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Check failed');
      setData(body);
    } catch (err) {
      setData(null);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const tampered = data?.status === 'tampered';

  return (
    <div className="min-h-screen bg-[#fafaf9]">
      <header className="px-4 pt-4">
        <div className="mx-auto flex max-w-3xl items-center justify-between rounded-full border border-[#ebebe8] bg-white px-4 py-2">
          <Link to="/" className="text-sm font-extrabold tracking-tight">FINOVA</Link>
          <Link className="text-sm font-semibold text-ink-muted" to="/login">Sign in</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-12">
        <p className="eyebrow">Auditor / donor</p>
        <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight md:text-5xl">Check a record. See a hash, not a person.</h1>
        <p className="mt-4 text-sm leading-relaxed text-ink-muted">
          Paste a loan reference such as FIN-1002, or a Solana transaction signature. This page recomputes the SHA-256 from the live database and compares it with the anchor. The name, CNIC, phone, and income are not in the memo and are not shown here.
        </p>
        <form className="mt-6 flex flex-col gap-3 sm:flex-row" onSubmit={submit}>
          <input className="field" value={q} onChange={(event) => setQ(event.target.value)} aria-label="Reference or signature" />
          <button className="btn-primary" disabled={busy} type="submit">{busy ? 'Checking…' : 'Verify'}</button>
        </form>
        {error && <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-950">{error}</p>}
        {data && (
          <section className={`mt-6 rounded-3xl p-6 ${tampered ? 'bg-rose-700 text-white' : 'bg-ink text-cream'}`}>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-gold">{data.status}</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight">{tampered ? 'This record does not match its anchor.' : 'The live record matches the anchor.'}</h2>
            <p className="mt-3 text-sm leading-relaxed opacity-80">{data.notice}</p>
            <ul className="mt-5 space-y-3">
              {data.events.map((event) => (
                <li key={event.id} className="rounded-2xl bg-white/10 p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{event.eventType?.replaceAll('_', ' ')}</span>
                    <Pill value={event.status}>{event.status}</Pill>
                    <span className="text-xs opacity-70">{event.mode === 'solana' ? 'Solana devnet' : 'Local anchor'}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed opacity-80">{event.summary}</p>
                  <p className="mt-2 break-all font-mono text-[11px] opacity-70">stored {event.hash}</p>
                  <p className="break-all font-mono text-[11px] opacity-70">now {event.recomputedHash}</p>
                  {event.explorerUrl && <a className="mt-2 inline-block underline" href={event.explorerUrl} target="_blank" rel="noreferrer">Explorer proof</a>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
