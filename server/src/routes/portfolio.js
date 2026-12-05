import { Router } from 'express';
import { Application, Loan, User } from '../models.js';
import { requireAuth, requireRole } from '../auth.js';
import { wrap } from '../http.js';
import { round2 } from '../money.js';
import { refreshActiveLoans } from '../workflow.js';
import { getModelCard } from '../scoring.js';

const router = Router();
router.use(requireAuth, requireRole('loan_officer', 'manager', 'admin'));

router.get('/', wrap(async (_req, res) => {
  await refreshActiveLoans();
  const [loans, applications, borrowers, model] = await Promise.all([
    Loan.find(),
    Application.find().select('status ai.riskBand ai.score createdAt'),
    User.countDocuments({ role: 'borrower' }),
    getModelCard(),
  ]);
  const disbursedLoans = loans.filter((loan) => loan.status === 'active' || loan.status === 'closed');
  const disbursed = round2(disbursedLoans.reduce((sum, loan) => sum + (loan.principal || 0), 0));
  const outstanding = round2(disbursedLoans.reduce((sum, loan) => sum + (loan.outstanding || 0), 0));
  const now = new Date();
  let due = 0;
  let paid = 0;
  const performance = { onTime: 0, late: 0, overdue: 0, pending: 0, partial: 0 };
  for (const loan of disbursedLoans) {
    for (const installment of loan.installments) {
      if (installment.status === 'on_time') performance.onTime += 1;
      else if (installment.status === 'late') performance.late += 1;
      else if (installment.status === 'overdue') performance.overdue += 1;
      else if (installment.status === 'partial') performance.partial += 1;
      else performance.pending += 1;
      const isDue = installment.dueDate && new Date(installment.dueDate) <= now;
      if (isDue) {
        due += installment.amountDue || 0;
        paid += Math.min(installment.amountPaid || 0, installment.amountDue || 0);
      }
    }
  }
  const riskOrder = ['Low', 'Medium', 'High'];
  const risk = riskOrder.map((band) => ({
    band,
    count: applications.filter((app) => app.ai?.riskBand === band).length,
  }));
  const months = new Map();
  for (const loan of disbursedLoans) {
    if (!loan.disbursedAt) continue;
    const date = new Date(loan.disbursedAt);
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    months.set(key, round2((months.get(key) || 0) + loan.principal));
  }
  const monthly = [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, amount]) => ({ month, disbursed: amount }));
  const par30 = round2(disbursedLoans.reduce((sum, loan) => {
    const late = (loan.installments || []).some((row) => {
      if (row.status === 'on_time' || row.status === 'pending') return false;
      const days = (now - new Date(row.dueDate)) / 86400000;
      return days > 30 && (row.amountPaid || 0) + 0.49 < row.amountDue;
    });
    return sum + (late ? (loan.outstanding || 0) : 0);
  }, 0));
  res.json({
    totals: {
      disbursed,
      outstanding,
      par30,
      repaymentRate: due > 0 ? round2(paid / due) : null,
      activeLoans: loans.filter((loan) => loan.status === 'active').length,
      closedLoans: loans.filter((loan) => loan.status === 'closed').length,
      waitingApplications: applications.filter((app) => app.status === 'submitted').length,
      borrowers,
      applications: applications.length,
    },
    risk,
    performance,
    monthly,
    model,
  });
}));

export default router;
