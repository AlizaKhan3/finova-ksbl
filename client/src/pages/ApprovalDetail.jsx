import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { pkr } from '../lib/format';
import { Banner, Factors, Pill } from '../components/Visuals';

export default function ApprovalDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function load() {
    return api(`/api/approvals/${id}`).then(setData);
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [id]);

  if (error && !data) return <Banner tone="error">{error}</Banner>;
  if (!data) return <p className="text-sm text-ink-muted">Loading the approval…</p>;
  const { approval, application } = data;
  const makerId = approval.makerId?._id || approval.makerId;
  const own = String(makerId) === String(user?.id);
  const open = approval.status === 'pending' || approval.status === 'escalated';

  async function act(path) {
    setBusy(true);
    setError('');
    try {
      await api(`/api/approvals/${id}/${path}`, { method: 'POST', body: { note } });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">Checker</p>
        <h1 className="mt-1 font-display text-3xl">{String(approval.action).replaceAll('_', ' ')}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <Pill value={approval.status} />
          <span>{pkr(approval.amount)} · {approval.tierRequired} tier</span>
        </div>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {application && (
        <section className="card p-5">
          <h2 className="section-title">{application.reference}</h2>
          <p className="mt-1 text-sm text-ink-muted">Score {application.ai?.score} · {application.ai?.riskBand} · {application.ai?.recommendation}</p>
          <Factors factors={application.ai?.factors} />
          {busy
            ? <span className="mt-3 inline-flex items-center gap-2 text-sm text-ink-muted" aria-live="polite"><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ink/15 border-t-ink" />Updating the file…</span>
            : <Link className="mt-3 inline-block text-sm link" to={`/applications/${application._id}`}>Open the file</Link>}
        </section>
      )}
      <section className="card p-5">
        <h2 className="section-title">Maker note</h2>
        <p className="mt-2 text-sm">{approval.makerNote || 'No note.'}</p>
        <p className="mt-2 text-xs text-ink-muted">Proposed by {approval.makerId?.name || 'the maker'}.</p>
      </section>
      {open && (
        <section className="card space-y-3 p-5">
          {own && <Banner>A different person must approve this. You made the recommendation.</Banner>}
          <label className="block">
            <span className="label">Checker note</span>
            <textarea className="field min-h-24" value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" type="button" disabled={busy || own} onClick={() => act('approve')}>{busy ? 'Working…' : 'Approve'}</button>
            <button className="btn-danger" type="button" disabled={busy || own} onClick={() => act('reject')}>Reject</button>
            {own && <button className="btn-ghost" type="button" disabled={busy} onClick={() => act('cancel')}>Cancel proposal</button>}
          </div>
        </section>
      )}
    </div>
  );
}
