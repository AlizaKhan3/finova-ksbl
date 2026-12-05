import { Router } from 'express';
import { Application, Loan } from '../models.js';
import { requireAuth, requireRole } from '../auth.js';
import { wrap } from '../http.js';
import { refreshActiveLoans } from '../workflow.js';
import { warningFor } from '../warnings.js';

const router = Router();
router.use(requireAuth, requireRole('loan_officer', 'admin'));

router.get('/', wrap(async (_req, res) => {
  await refreshActiveLoans();
  const loans = await Loan.find({ status: 'active' }).populate('borrower', 'name');
  const apps = await Application.find({ _id: { $in: loans.map((loan) => loan.application) } })
    .select('monthlyRevenue monthlyIncome');
  const revenue = new Map(apps.map((app) => [String(app._id), app.monthlyRevenue || app.monthlyIncome]));
  const warnings = loans
    .map((loan) => warningFor(loan, revenue.get(String(loan.application))))
    .filter(Boolean)
    .sort((a, b) => (a.level === b.level ? b.maxDaysPastDue - a.maxDaysPastDue : a.level === 'high' ? -1 : 1));
  res.json({ warnings });
}));

export default router;
