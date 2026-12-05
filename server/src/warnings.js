import { round2 } from './money.js';

/** Early-warning signal from repayment behaviour and a drop in reported revenue. */
export function warningFor(loan, applicationRevenue) {
  if (loan.status !== 'active' || loan.warningAck?.note) return null;
  const now = new Date();
  let overdue = 0;
  let late = 0;
  let partial = 0;
  let maxDays = 0;
  let worstNumber = null;
  for (const row of loan.installments || []) {
    if (row.status === 'overdue') {
      overdue += 1;
      const days = Math.max(0, Math.floor((now - new Date(row.dueDate)) / 86400000));
      if (days >= maxDays) {
        maxDays = days;
        worstNumber = row.number;
      }
    } else if (row.status === 'late') late += 1;
    else if (row.status === 'partial') partial += 1;
  }
  const reasons = [];
  if (overdue) {
    reasons.push(`${overdue} installment${overdue === 1 ? '' : 's'} overdue, longest ${maxDays} days past due on installment ${worstNumber}.`);
  }
  if (late) reasons.push(`${late} installment${late === 1 ? ' was' : 's were'} paid after the grace period.`);
  if (partial) reasons.push(`${partial} payment${partial === 1 ? '' : 's'} arrived short of the amount due.`);
  let declinePct = null;
  const reported = Number(loan.reportedMonthlyRevenue);
  const baseline = Number(applicationRevenue);
  if (Number.isFinite(reported) && Number.isFinite(baseline) && baseline > 0) {
    declinePct = Math.round((1 - reported / baseline) * 100);
    if (declinePct >= 15) {
      reasons.push(`Reported revenue is Rs ${Math.round(reported).toLocaleString('en-PK')}, ${declinePct}% below the Rs ${Math.round(baseline).toLocaleString('en-PK')} on the application.`);
    }
  }
  if (!reasons.length) return null;
  const level = overdue >= 2 || maxDays > 14 ? 'high' : 'medium';
  const action = level === 'high'
    ? `Call within 7 days about installment ${worstNumber} (${maxDays} days past due) and agree a plan before any further credit.`
    : `Visit on the next collection day${declinePct >= 15 ? ` and ask why revenue is down ${declinePct}%` : ''}.`;
  return {
    level,
    reasons,
    action,
    loanId: String(loan._id || loan.id),
    reference: loan.reference,
    borrowerName: loan.borrower?.name || '',
    overdue,
    maxDaysPastDue: maxDays,
    declinePct,
    reportedMonthlyRevenue: Number.isFinite(reported) ? round2(reported) : null,
  };
}
