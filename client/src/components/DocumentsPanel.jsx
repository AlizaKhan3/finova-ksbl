import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Banner } from './Visuals';

const TYPES = [
  ['cnic_front', 'CNIC front'],
  ['cnic_back', 'CNIC back'],
  ['utility_bill', 'Utility bill'],
  ['wallet_statement', 'Wallet statement'],
  ['bank_statement', 'Bank statement'],
  ['company_registration', 'Company registration'],
  ['business_photo', 'Business photo'],
];

export default function DocumentsPanel({ applicationId, staff }) {
  const [docs, setDocs] = useState(null);
  const [type, setType] = useState('cnic_front');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function load() {
    return api(`/api/applications/${applicationId}/documents`).then((data) => setDocs(data)).catch((err) => setError(err.message));
  }

  useEffect(() => { load(); }, [applicationId]);

  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const body = new FormData();
      body.set('file', file);
      body.set('type', type);
      const token = localStorage.getItem('finova_token');
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://127.0.0.1:4318'}/api/applications/${applicationId}/documents`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Upload failed');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-5">
      <p className="eyebrow">Documents</p>
      <h2 className="mt-1 font-display text-2xl">Evidence on the file</h2>
      <p className="mt-2 text-sm text-stone-600">PDF, JPG, or PNG, up to 5 MB. Registry matches are labelled Simulated registry (demo). The model does not read these files.</p>
      {error && <div className="mt-3"><Banner tone="error">{error}</Banner></div>}
      {!docs && <p className="mt-3 text-sm text-stone-500">Loading documents…</p>}
      <ul className="mt-3 space-y-2">
        {(docs?.documents || []).map((doc) => (
          <li key={doc.id || doc._id} className="rounded-xl border border-sand px-3 py-2 text-sm">
            <div className="font-medium">{doc.type} · {doc.status}</div>
            {doc.message && <p>{doc.message}</p>}
            {staff && doc.registryLabel && <p className="text-xs text-stone-500">{doc.registryLabel}: {doc.registry?.status}</p>}
            {staff && <p className="text-xs text-stone-500">Risk {doc.riskScore} ({doc.riskLevel}). {(doc.flags || []).map((flag) => flag.code).join(', ')}</p>}
            {staff && (doc.id || doc._id) && <Link className="mt-1 inline-block text-sm text-forest underline" to={`/documents/${doc.id || doc._id}`}>Review</Link>}
          </li>
        ))}
        {docs && docs.documents.length === 0 && <li className="text-sm text-stone-500">No documents uploaded.</li>}
      </ul>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <select className="field sm:max-w-xs" value={type} onChange={(event) => setType(event.target.value)}>
          {TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <label className="btn-ghost cursor-pointer">
          {busy ? 'Uploading…' : 'Upload'}
          <input className="sr-only" type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={upload} disabled={busy} />
        </label>
      </div>
    </section>
  );
}
