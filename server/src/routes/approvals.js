import { Router } from 'express';
import { Application, Approval, SecurityEvent } from '../models.js';
import { requireAuth, requireRole } from '../auth.js';
import { httpError, wrap } from '../http.js';
import { isStaff, approveProposal, cancelProposal, listApprovals, rejectProposal, retryProposal } from '../approvals.js';

const router = Router();
router.use(requireAuth);

router.get('/', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const approvals = await listApprovals(req.user, req.query);
  res.json({ approvals });
}));

router.get('/:id', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const approval = await Approval.findById(req.params.id).populate('makerId', 'name role').populate('checkerId', 'name role');
  if (!approval) throw httpError(404, 'Approval not found.');
  const application = approval.applicationId ? await Application.findById(approval.applicationId) : null;
  res.json({ approval, application });
}));

router.post('/:id/approve', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const approval = await Approval.findById(req.params.id);
  if (!approval) throw httpError(404, 'Approval not found.');
  const result = await approveProposal(approval, req.user, req.body?.note);
  res.json(result);
}));

router.post('/:id/reject', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const approval = await Approval.findById(req.params.id);
  if (!approval) throw httpError(404, 'Approval not found.');
  const approvalResult = await rejectProposal(approval, req.user, req.body?.note);
  res.json({ approval: approvalResult });
}));

router.post('/:id/cancel', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const approval = await Approval.findById(req.params.id);
  if (!approval) throw httpError(404, 'Approval not found.');
  res.json({ approval: await cancelProposal(approval, req.user, req.body?.note) });
}));

router.post('/:id/retry', requireRole('admin'), wrap(async (req, res) => {
  const approval = await Approval.findById(req.params.id);
  if (!approval) throw httpError(404, 'Approval not found.');
  res.json(await retryProposal(approval));
}));

export default router;

export const securityRouter = Router();
securityRouter.use(requireAuth, requireRole('admin'));
securityRouter.get('/', wrap(async (_req, res) => {
  const events = await SecurityEvent.find().sort({ at: -1 }).limit(200);
  res.json({ events });
}));

export { isStaff };
