import { round2 } from './money.js';

export function addMonths(date, months) {
  const next = new Date(date);
  const day = next.getDate();
  next.setDate(1);
  next.setMonth(next.getMonth() + months);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(day, lastDay));
  return next;
}

export function estimateEmi(principal, annualRate, months) {
  const r = annualRate / 100 / 12;
  if (!months) return 0;
  if (r === 0) return round2(principal / months);
  const pow = (1 + r) ** months;
  return round2((principal * r * pow) / (pow - 1));
}

/** Declining-balance schedule. First installment is one month after startDate. */
export function buildSchedule({ principal, annualRate, tenureMonths, startDate }) {
  const r = annualRate / 100 / 12;
  const emi = estimateEmi(principal, annualRate, tenureMonths);
  let balance = round2(principal);
  const installments = [];
  for (let number = 1; number <= tenureMonths; number += 1) {
    const interest = round2(balance * r);
    const principalPart = number === tenureMonths ? balance : round2(Math.min(balance, emi - interest));
    const amountDue = round2(principalPart + interest);
    balance = round2(Math.max(0, balance - principalPart));
    installments.push({
      number,
      dueDate: addMonths(startDate, number),
      amountDue,
      principalPart,
      interestPart: interest,
      amountPaid: 0,
      status: 'pending',
    });
  }
  return { emi, installments };
}

export function syncLoan(loan) {
  const now = new Date();
  for (const installment of loan.installments) {
    if (installment.status === 'on_time' || installment.status === 'late') continue;
    const paid = installment.amountPaid || 0;
    const open = paid + 0.49 < installment.amountDue;
    if (loan.status === 'active' && open && installment.dueDate && new Date(installment.dueDate) < now) {
      installment.status = paid > 0 ? 'partial' : 'overdue';
    }
  }
  loan.totalPaid = round2(loan.installments.reduce((sum, row) => sum + (row.amountPaid || 0), 0));
  let principalPaid = 0;
  for (const installment of loan.installments) {
    const paid = installment.amountPaid || 0;
    if (!installment.amountDue) continue;
    if (paid + 0.49 >= installment.amountDue) principalPaid += installment.principalPart || 0;
    else principalPaid += (installment.principalPart || 0) * (paid / installment.amountDue);
  }
  loan.outstanding = round2(Math.max(0, (loan.principal || 0) - principalPaid));
  const settled = loan.installments.length > 0
    && loan.installments.every((row) => (row.amountPaid || 0) + 0.49 >= row.amountDue);
  if (loan.status === 'active' && settled) loan.status = 'closed';
}
