import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { prettyDate } from '../lib/format';
import { Banner } from '../components/Visuals';

export default function Security() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/security-events').then(setData).catch((err) => setError(err.message));
  }, []);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <p className="text-sm text-stone-500">Loading security events…</p>;

  const events = data.events || [];
  const blocklist = data.blocklist || { total: 0, byType: [] };

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Admin</p>
        <h1 className="mt-1 font-display text-3xl md:text-4xl">Security</h1>
        <p className="mt-2 max-w-2xl text-sm text-stone-600">
          Denied attempts, and a count of blocklist entries. Only an HMAC prefix is shown. Full identifiers stay in the database.
        </p>
      </div>

      <section className="card p-5">
        <h2 className="font-display text-2xl">Blocklist</h2>
        <p className="mt-1 text-sm text-stone-500">{blocklist.total} entr{blocklist.total === 1 ? 'y' : 'ies'}.</p>
        <ul className="mt-4 space-y-3">
          {(blocklist.byType || []).map((row) => (
            <li key={row.type} className="rounded-2xl border border-[#e6e2da] px-4 py-3 text-sm">
              <div className="font-medium">{row.type}</div>
              <p className="mt-1 text-stone-600">{row.count} total · {row.active} active</p>
              <p className="mt-1 font-mono text-xs text-stone-500">
                HMAC prefix {(row.hmacPrefixes || []).map((prefix) => `${prefix}…`).join(', ') || '—'}
              </p>
            </li>
          ))}
          {(blocklist.byType || []).length === 0 && <li className="text-sm text-stone-500">The blocklist is empty.</li>}
        </ul>
      </section>

      <section className="card p-5">
        <h2 className="font-display text-2xl">Denied attempts</h2>
        <ul className="mt-4 divide-y divide-sand">
          {events.map((event) => (
            <li key={event.id} className="py-3 text-sm">
              <div className="font-medium">{event.action || 'denied'}{event.code ? ` · ${event.code}` : ''}</div>
              <p className="text-xs text-stone-500">
                {prettyDate(event.at)}
                {event.entityId ? ` · entity ${event.entityId}` : ''}
                {event.actorId ? ` · actor ${event.actorId}` : ''}
              </p>
            </li>
          ))}
          {events.length === 0 && <li className="py-4 text-sm text-stone-500">No denied attempts recorded.</li>}
        </ul>
      </section>
    </div>
  );
}
