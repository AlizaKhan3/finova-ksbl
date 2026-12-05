import { round2 } from './money.js';
import { dscrThresholds } from './dscr.js';

function contextOf(applicationRevenue) {
  if (applicationRevenue != null && typeof applicationRevenue === 'object') return applicationRevenue;
  return { revenue: applicationRevenue };
}

/** Early-warning signal. Levels are info, warning, and critical. */
export function warningFor(loan, applicationRevenue) {
  if (loan.status !== 'active' || loan.warningAck?.note) return null;
  const context = contextOf(applicationRevenue);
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
  let rank = 0;
  const bump = (level) => { rank = Math.max(rank, level); };
  if (overdue) {
    reasons.push(`${overdue} installment${overdue === 1 ? '' : 's'} overdue, longest ${maxDays} days past due on installment ${worstNumber}.`);
    bump(maxDays > 14 ? 3 : 2);
  }
  const ordered = [...(loan.installments || [])].sort((a, b) => (a.number || 0) - (b.number || 0));
  const lateInLast3 = ordered.slice(-3).filter((row) => row.status === 'late').length;
  if (lateInLast3 >= 2) {
    reasons.push(`${lateInLast3} of the last 3 installments were paid after the grace period.`);
    bump(2);
  } else if (late) {
    reasons.push(`${late} installment${late === 1 ? ' was' : 's were'} paid after the grace period.`);
    bump(2);
  }
  if (partial) {
    reasons.push(`${partial} payment${partial === 1 ? '' : 's'} arrived short of the amount due.`);
    bump(2);
  }
  let dueSoon = 0;
  for (const row of loan.installments || []) {
    if (row.status === 'on_time' || row.status === 'late') continue;
    const daysUntil = Math.ceil((new Date(row.dueDate) - now) / 86400000);
    if (daysUntil >= 0 && daysUntil <= 3 && (row.amountPaid || 0) < (row.amountDue || 0)) dueSoon += 1;
  }
  if (dueSoon) {
    reasons.push(`${dueSoon} installment${dueSoon === 1 ? ' is' : 's are'} due within 3 days.`);
    bump(1);
  }
  let declinePct = null;
  const reported = Number(loan.reportedMonthlyRevenue);
  const baseline = Number(context.revenue);
  if (Number.isFinite(reported) && Number.isFinite(baseline) && baseline > 0) {
    declinePct = Math.round((1 - reported / baseline) * 100);
    if (declinePct >= 15) {
      reasons.push(`Reported revenue is Rs ${Math.round(reported).toLocaleString('en-PK')}, ${declinePct}% below the Rs ${Math.round(baseline).toLocaleString('en-PK')} on the application.`);
      bump(2);
    }
  }
  const { highRiskBelow } = dscrThresholds();
  const dscr = Number(context.dscr);
  if (Number.isFinite(dscr) && dscr < highRiskBelow) {
    reasons.push(`Rescored DSCR is ${dscr.toFixed(2)}, below ${highRiskBelow}.`);
    bump(3);
  }
  const applicationScore = Number(context.applicationScore);
  const latestScore = Number(context.latestScore);
  if (Number.isFinite(applicationScore) && Number.isFinite(latestScore) && applicationScore - latestScore >= 50) {
    reasons.push(`The latest score is ${Math.round(latestScore)}, at least 50 points below the ${Math.round(applicationScore)} on the application.`);
    bump(2);
  }
  if (!reasons.length) return null;
  const level = rank >= 3 ? 'critical' : rank >= 2 ? 'warning' : 'info';
  const action = level === 'critical'
    ? (worstNumber
      ? `Call within 7 days about installment ${worstNumber} (${maxDays} days past due) and agree a plan before any further credit.`
      : 'Call within 7 days. Rescored affordability is below the high-risk line, so agree a plan before any further credit.')
    : level === 'warning'
      ? `Visit on the next collection day${declinePct >= 15 ? ` and ask why revenue is down ${declinePct}%` : ''}.`
      : 'Note the installment coming due and confirm the borrower still expects to pay.';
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
