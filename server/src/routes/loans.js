import { Router } from 'express';
import { Application, AuditEvent, Loan } from '../models.js';
import { requireAuth, requireRole } from '../auth.js';
import { httpError, wrap } from '../http.js';
import { idOf } from '../money.js';
import { disburseLoan, recordPayment, refreshActiveLoans } from '../workflow.js';
import { flags, isStaff, proposeDisburse } from '../approvals.js';
import { syncLoan } from '../schedule.js';

const router = Router();
router.use(requireAuth);

function staff(user) {
  return isStaff(user);
}

router.get('/', wrap(async (req, res) => {
  await refreshActiveLoans();
  const filter = staff(req.user) ? {} : { borrower: req.user.id };
  const loans = await Loan.find(filter)
    .sort({ createdAt: -1 })
    .limit(200)
    .populate('borrower', 'name email city phone')
    .populate('officer', 'name');
  res.json({ loans });
}));

router.get('/:id', wrap(async (req, res) => {
  const loan = await Loan.findById(req.params.id)
    .populate('borrower', 'name email city phone')
    .populate('officer', 'name');
  if (!loan) throw httpError(404, 'Loan not found.');
  if (!staff(req.user) && idOf(loan.borrower) !== req.user.id) throw httpError(403, 'You cannot open this loan.');
  if (loan.status === 'active') {
    syncLoan(loan);
    if (loan.isModified()) await loan.save();
  }
  const application = await Application.findById(loan.application).select('reference applicantName status ai.score ai.riskBand purpose');
  const audits = await AuditEvent.find({ loanId: loan.id }).sort({ createdAt: 1 }).populate('actor', 'name role');
  res.json({ loan, application, audits });
}));

router.post('/:id/disburse', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const loan = await Loan.findById(req.params.id);
  if (!loan) throw httpError(404, 'Loan not found.');
  if (flags().makerChecker && loan.status === 'approved') {
    const approval = await proposeDisburse(loan, req.user, req.body?.note);
    res.status(201).json({ approval, loan });
    return;
  }
  await disburseLoan(loan, req.user, {});
  const fresh = await Loan.findById(loan.id).populate('borrower', 'name email city phone').populate('officer', 'name');
  res.json({ loan: fresh });
}));

router.post('/:id/repayments', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const loan = await Loan.findById(req.params.id);
  if (!loan) throw httpError(404, 'Loan not found.');
  await recordPayment(loan, req.body, req.user);
  const fresh = await Loan.findById(loan.id).populate('borrower', 'name email city phone').populate('officer', 'name');
  const audits = await AuditEvent.find({ loanId: loan.id }).sort({ createdAt: 1 }).populate('actor', 'name role');
  res.json({ loan: fresh, audits });
}));

export default router;
