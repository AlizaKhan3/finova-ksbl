import { Router } from 'express';
import { Application, AuditEvent } from '../models.js';
import { wrap, httpError } from '../http.js';
import { verifyAudit } from '../audit.js';

const router = Router();

const NOTICE = 'Only a SHA-256 hash is anchored. The name, CNIC, phone, income, and the rest of the file stay in the lender database. They are not written into the Solana memo.';

router.get('/verify', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 4) throw httpError(400, 'Paste a reference like FIN-1002, or a transaction signature.');
  const events = await findEvents(q);
  if (!events.length) throw httpError(404, 'No anchored event matches that reference or signature.');
  const checked = [];
  for (const event of events.slice(0, 12)) {
    const result = await verifyAudit(event);
    checked.push({
      id: event.id,
      eventType: event.eventType,
      reference: event.reference || null,
      mode: event.mode,
      hash: event.hash,
      recomputedHash: result.recomputedHash,
      status: result.status,
      summary: result.summary,
      explorerUrl: result.explorerUrl,
      chainChecked: Boolean(result.chain?.checked),
    });
  }
  const worst = checked.some((row) => row.status === 'tampered')
    ? 'tampered'
    : checked.some((row) => row.status === 'unverified')
      ? 'unverified'
      : 'intact';
  res.json({ query: q, notice: NOTICE, status: worst, events: checked });
}));

async function findEvents(q) {
  const bySignature = await AuditEvent.find({ signature: q }).sort({ createdAt: 1 });
  if (bySignature.length) return tag(bySignature);
  const byHash = await AuditEvent.find({ hash: q.toLowerCase() }).sort({ createdAt: 1 });
  if (byHash.length) return tag(byHash);
  const app = await Application.findOne({
    $or: [{ reference: q.toUpperCase() }, { reference: q }],
  }).select('_id reference');
  if (!app && /^[a-f0-9]{24}$/i.test(q)) {
    const byId = await Application.findById(q).select('_id reference');
    if (byId) return tag(await AuditEvent.find({ applicationId: byId.id }).sort({ createdAt: 1 }), byId.reference);
  }
  if (!app) return [];
  return tag(await AuditEvent.find({ applicationId: app.id }).sort({ createdAt: 1 }), app.reference);
}

function tag(events, reference) {
  return events.map((event) => {
    event.reference = reference || event.reference;
    return event;
  });
}

export default router;
