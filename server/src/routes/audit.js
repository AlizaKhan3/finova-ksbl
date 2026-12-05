import { Router } from 'express';
import { Application, AuditEvent, Loan } from '../models.js';
import { requireAuth, requireRole } from '../auth.js';
import { httpError, wrap } from '../http.js';
import { demoRestore, demoTamper, reanchor, verifyAudit } from '../audit.js';

const router = Router();
router.use(requireAuth);

async function canSee(user, event) {
  if (user.role === 'admin' || user.role === 'loan_officer' || user.role === 'manager') return true;
  if (event.applicationId) {
    const app = await Application.findById(event.applicationId).select('borrower');
    if (app && String(app.borrower) === user.id) return true;
  }
  if (event.loanId) {
    const loan = await Loan.findById(event.loanId).select('borrower');
    if (loan && String(loan.borrower) === user.id) return true;
  }
  return false;
}

router.post('/reanchor-mocks', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const events = await AuditEvent.find({
    $or: [{ mode: 'mock' }, { signature: /^mock_/ }],
  }).limit(200);
  const updated = [];
  for (const event of events) {
    await reanchor(event);
    updated.push({ id: event.id, mode: event.mode, signature: event.signature });
  }
  res.json({ count: updated.length, events: updated });
}));

router.get('/', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const filter = {};
  if (req.query.applicationId) filter.applicationId = String(req.query.applicationId);
  const events = await AuditEvent.find(filter).sort({ createdAt: -1 }).limit(300).populate('actor', 'name role');
  res.json({ events });
}));

router.get('/:id', wrap(async (req, res) => {
  const event = await AuditEvent.findById(req.params.id).populate('actor', 'name role');
  if (!event) throw httpError(404, 'Audit event not found.');
  if (!(await canSee(req.user, event))) throw httpError(403, 'You cannot open this audit event.');
  res.json({ event });
}));

router.post('/:id/verify', wrap(async (req, res) => {
  const event = await AuditEvent.findById(req.params.id);
  if (!event) throw httpError(404, 'Audit event not found.');
  if (!(await canSee(req.user, event))) throw httpError(403, 'You cannot verify this audit event.');
  const result = await verifyAudit(event);
  res.json({ event, result });
}));

router.post('/:id/demo-tamper', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const event = await AuditEvent.findById(req.params.id);
  if (!event) throw httpError(404, 'Audit event not found.');
  await demoTamper(event);
  const result = await verifyAudit(event);
  res.json({ event, result });
}));

router.post('/:id/reanchor', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const event = await AuditEvent.findById(req.params.id);
  if (!event) throw httpError(404, 'Audit event not found.');
  await reanchor(event);
  const result = await verifyAudit(event);
  res.json({ event, result });
}));

router.post('/:id/demo-restore', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const event = await AuditEvent.findById(req.params.id);
  if (!event) throw httpError(404, 'Audit event not found.');
  await demoRestore(event);
  const result = await verifyAudit(event);
  res.json({ event, result });
}));

export default router;
