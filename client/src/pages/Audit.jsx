import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { prettyDate } from '../lib/format';
import { Banner, Pill } from '../components/Visuals';

export default function AuditPage() {
  const [events, setEvents] = useState(null);
  const [health, setHealth] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    api('/api/audit').then((data) => setEvents(data.events)).catch((err) => setError(err.message));
    api('/api/health').then(setHealth).catch(() => {});
  }, []);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!events) return <p className="text-sm text-stone-500">Loading the audit trail…</p>;
  const solana = health?.solana;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">Audit trail</h1>
        <p className="mt-3 max-w-2xl rounded-2xl border border-[#e6e2da] bg-white px-4 py-3 text-sm leading-relaxed text-stone-700">
          Only the SHA-256 hash is anchored. The Solana memo does not contain a name, CNIC, phone, or income. Donors can check a reference at the public verifier without an account.
          {' '}<Link className="font-semibold text-forest underline" to="/verify">Open auditor verify</Link>
        </p>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-stone-600">
          Each event stores a SHA-256 hash of a canonical JSON record. Verify recomputes that hash from the live database.
          {solana?.mode === 'devnet'
            ? ` New events are written as Solana devnet memos from ${solana.address}.`
            : ` ${solana?.warning || 'Solana is in local mode, so hashes are stored in MongoDB and still verify.'}`}
        </p>
        <button
          type="button"
          className="btn-ghost mt-3"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setNote('');
            try {
              const data = await api('/api/audit/reanchor-mocks', { method: 'POST', body: {} });
              const onChain = data.events.filter((event) => event.mode === 'solana').length;
              setNote(onChain
                ? `Re-anchored ${onChain} of ${data.count} mock events on devnet.`
                : `Checked ${data.count} mock events. They stayed local. Fund the devnet wallet, restart the API, then press this again.`);
              const fresh = await api('/api/audit');
              setEvents(fresh.events);
              setHealth(await api('/api/health'));
            } catch (err) {
              setNote(err.message);
            } finally {
              setBusy(false);
            }
          }}
        >{busy ? 'Re-anchoring…' : 'Re-anchor mock events'}</button>
        {note && <p className="mt-2 text-sm text-stone-600">{note}</p>}
      </div>
      <div className="space-y-3">
        {events.map((event) => <EventCard key={event._id} event={event} />)}
        {events.length === 0 && <p className="text-sm text-stone-500">No events yet.</p>}
      </div>
    </div>
  );
}

function EventCard({ event }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(path) {
    setBusy(true);
    setError('');
    try {
      const data = await api(`/api/audit/${event._id}/${path}`, { method: 'POST' });
      setResult(data.result);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-medium">{event.eventType.replaceAll('_', ' ')}</h2>
        <Pill value={event.mode}>{event.mode === 'solana' ? 'Solana devnet' : 'Local anchor'}</Pill>
        {result && <Pill value={result.status}>{result.status}</Pill>}
        <span className="text-xs text-stone-500">{prettyDate(event.createdAt)}{event.actor?.name ? ` · ${event.actor.name}` : ''}</span>
      </div>
      <p className="mt-2 break-all font-mono text-[11px] text-stone-500">{event.hash}</p>
      {event.applicationId && (
        <Link className="mt-2 inline-block text-sm text-forest underline" to={`/applications/${event.applicationId}`}>Open application</Link>
      )}
      {result && <p className="mt-2 text-sm leading-relaxed">{result.summary}</p>}
      {result?.explorerUrl && (
        <a className="mt-1 inline-block text-sm text-forest underline" href={result.explorerUrl} target="_blank" rel="noreferrer">View memo on Solana explorer</a>
      )}
      {event.chainError && event.mode === 'mock' && <p className="mt-1 text-xs text-stone-500">{event.chainError}</p>}
      {error && <p className="mt-2 text-sm text-clay">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-ghost px-3 py-1.5" type="button" disabled={busy} onClick={() => run('verify')}>Verify</button>
        {event.eventType === 'application_submitted' && (
          <>
            <button className="btn-ghost px-3 py-1.5" type="button" disabled={busy} onClick={() => {
              if (window.confirm('Change the live loan amount by PKR 500 and leave the anchor untouched?')) run('demo-tamper');
            }}>Tamper test</button>
            <button className="btn-ghost px-3 py-1.5" type="button" disabled={busy} onClick={() => run('demo-restore')}>Restore record</button>
          </>
        )}
      </div>
    </article>
  );
}
