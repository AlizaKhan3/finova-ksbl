import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, apiBlob } from '../lib/api';
import { Banner } from '../components/Visuals';

const ACTIONS = [
  ['verified', 'Verify', 'btn-primary'],
  ['rejected', 'Reject', 'btn-ghost'],
  ['fraud_suspected', 'Fraud suspected', 'btn-danger'],
];

export default function DocumentReview() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  function load() {
    return api(`/api/documents/${id}`).then(setData);
  }

  useEffect(() => {
    let url = '';
    let cancel = false;
    setData(null);
    setPreview(null);
    setError('');
    setPreviewError('');
    load().catch((err) => { if (!cancel) setError(err.message); });
    apiBlob(`/api/documents/${id}/file`)
      .then(({ blob, mime }) => {
        const next = URL.createObjectURL(blob);
        if (cancel) {
          URL.revokeObjectURL(next);
          return;
        }
        url = next;
        setPreview({ url: next, mime });
      })
      .catch((err) => { if (!cancel) setPreviewError(err.message); });
    return () => {
      cancel = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  if (error && !data) return <Banner tone="error">{error}</Banner>;
  if (!data) return <p className="text-sm text-ink-muted">Loading the document…</p>;

  const doc = data.document;
  const fields = data.extracted?.fields || {};
  const fieldRows = Object.entries(fields);
  const noteReady = note.trim().length >= 8;

  async function review(decision) {
    setBusy(decision);
    setError('');
    try {
      await api(`/api/documents/${id}/review`, { method: 'POST', body: { decision, note: note.trim() } });
      setNote('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Document review</p>
        <h1 className="mt-1 page-title">{doc.type?.replaceAll('_', ' ')}</h1>
        <p className="mt-2 text-sm text-ink-muted">
          {data.application?.reference} · {data.application?.applicantName}
          {data.application?.id && (
            <>
              {' · '}
              <Link className="link" to={`/applications/${data.application.id}`}>Back to the application</Link>
            </>
          )}
        </p>
      </div>
      {error && <Banner tone="error">{error}</Banner>}

      <section className="card p-5">
        <h2 className="section-title">File</h2>
        <p className="mt-1 text-sm text-ink-muted">Loaded through the signed-in download. The model does not read this file.</p>
        {previewError && <p className="mt-3 text-sm text-clay">{previewError}</p>}
        {!preview && !previewError && <p className="mt-3 text-sm text-ink-muted">Loading the file…</p>}
        {preview && preview.mime.startsWith('image/') && (
          <img className="mt-4 max-h-[28rem] w-full rounded-2xl border border-[#ebebe8] object-contain" src={preview.url} alt="Uploaded document" />
        )}
        {preview && preview.mime.includes('pdf') && (
          <iframe className="mt-4 h-[28rem] w-full rounded-2xl border border-[#ebebe8]" title="Uploaded document" src={preview.url} />
        )}
        {preview && !preview.mime.startsWith('image/') && !preview.mime.includes('pdf') && (
          <p className="mt-3 text-sm text-ink-muted">This file type cannot be previewed here. Download it from the same signed-in link if you need the bytes.</p>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="card p-5">
          <h2 className="section-title">Declared</h2>
          <p className="mt-1 text-sm text-ink-muted">What the application says.</p>
          <dl className="mt-4 space-y-3 text-sm">
            {(data.declared || []).map((row) => (
              <div key={row.label}>
                <dt className="text-xs uppercase tracking-wider text-ink-muted">{row.label}</dt>
                <dd className="mt-0.5">{row.value}</dd>
              </div>
            ))}
            {(data.declared || []).length === 0 && <p className="text-ink-muted">Nothing declared for this type.</p>}
          </dl>
        </article>
        <article className="card p-5">
          <h2 className="section-title">Extracted</h2>
          <p className="mt-1 text-sm text-ink-muted">Source {data.extracted?.source || 'none'} · confidence {data.extracted?.confidence ?? 0}. The model does not set these numbers.</p>
          <dl className="mt-4 space-y-3 text-sm">
            {fieldRows.map(([key, value]) => (
              <div key={key}>
                <dt className="text-xs uppercase tracking-wider text-ink-muted">{key}</dt>
                <dd className="mt-0.5">{String(value)}</dd>
              </div>
            ))}
            {fieldRows.length === 0 && <p className="text-ink-muted">No fields were extracted from this file.</p>}
          </dl>
        </article>
      </section>

      <section className="card p-5">
        <h2 className="section-title">Registry</h2>
        <p className="mt-2 text-sm">
          {data.registryLabel}: {doc.registry?.status || 'not checked'}
          {doc.registry?.matchedCompanyId ? ` · matched ${doc.registry.matchedCompanyId}` : ''}
        </p>
      </section>

      <section className="card p-5">
        <h2 className="section-title">Flags and risk</h2>
        <p className="mt-2 text-sm font-medium">Risk level {doc.riskLevel || '—'} · score {doc.riskScore ?? 0} · status {doc.status}</p>
        <ul className="mt-3 space-y-2">
          {(doc.flags || []).map((flag, index) => (
            <li key={`${flag.code}-${index}`} className="rounded-xl border border-line px-3 py-2 text-sm">
              <span className="font-medium">{flag.code}</span> · {flag.severity}. {flag.message}
              {flag.evidence ? <span className="mt-1 block text-xs text-ink-muted">Evidence: {flag.evidence}</span> : null}
            </li>
          ))}
          {(doc.flags || []).length === 0 && <li className="text-sm text-ink-muted">No flags on this document.</li>}
        </ul>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="section-title">Review</h2>
        <label className="block">
          <span className="label">Review note</span>
          <textarea className="field min-h-24" value={note} onChange={(event) => setNote(event.target.value)} placeholder="At least 8 characters. Say what you checked." />
          <span className="hint">{note.trim().length} / 8 characters minimum.</span>
        </label>
        {doc.review?.note && <p className="text-sm text-ink-muted">Last note: {doc.review.note}</p>}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {ACTIONS.map(([decision, label, className]) => (
            <button key={decision} className={className} type="button" disabled={!noteReady || !!busy} onClick={() => review(decision)}>
              {busy === decision ? 'Saving…' : label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
