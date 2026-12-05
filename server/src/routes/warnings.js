import { Router } from 'express';
import { Application, Loan } from '../models.js';
import { requireAuth, requireRole } from '../auth.js';
import { wrap } from '../http.js';
import { refreshActiveLoans } from '../workflow.js';
import { warningFor } from '../warnings.js';

const router = Router();
router.use(requireAuth, requireRole('loan_officer', 'manager', 'admin'));

router.get('/', wrap(async (_req, res) => {
  await refreshActiveLoans();
  const loans = await Loan.find({ status: 'active' }).populate('borrower', 'name');
  const apps = await Application.find({ _id: { $in: loans.map((loan) => loan.application) } })
    .select('monthlyRevenue monthlyIncome ai');
  const byApp = new Map(apps.map((app) => [String(app._id), app]));
  const rank = { critical: 0, warning: 1, info: 2 };
  const warnings = loans
    .map((loan) => {
      const app = byApp.get(String(loan.application));
      return warningFor(loan, {
        revenue: app?.monthlyRevenue || app?.monthlyIncome,
        dscr: app?.ai?.affordability?.dscr,
        applicationScore: app?.ai?.applicationScore ?? app?.ai?.score,
        latestScore: app?.ai?.score,
      });
    })
    .filter(Boolean)
    .sort((a, b) => (rank[a.level] ?? 9) - (rank[b.level] ?? 9) || b.maxDaysPastDue - a.maxDaysPastDue);
  res.json({ warnings });
}));

router.post('/:loanId/ack', wrap(async (req, res) => {
  const note = String(req.body?.note || '').trim();
  if (note.length < 8) {
    const error = new Error('note must explain why this alert is acknowledged.');
    error.status = 400;
    throw error;
  }
  const loan = await Loan.findById(req.params.loanId);
  if (!loan) {
    const error = new Error('Loan not found.');
    error.status = 404;
    throw error;
  }
  loan.warningAck = { note, at: new Date(), officerId: req.user.id };
  await loan.save();
  res.json({ loanId: loan.id, warningAck: loan.warningAck });
}));

export default router;
