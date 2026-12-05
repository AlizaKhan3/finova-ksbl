/** DSCR bands. Spec names win when both a spec name and its alias are set. */

function readFloat(name) {
  const raw = process.env[name];
  if (raw == null || String(raw).trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export function dscrThresholds() {
  const highRiskBelow = readFloat('DSCR_HIGH_RISK_BELOW') ?? readFloat('DSCR_HIGH_RISK') ?? 1.2;
  let comfortableAbove = readFloat('DSCR_COMFORTABLE_ABOVE') ?? readFloat('DSCR_COMFORTABLE') ?? 1.5;
  if (comfortableAbove < highRiskBelow) comfortableAbove = highRiskBelow;
  return { highRiskBelow, comfortableAbove };
}

function emi(principal, annualRate, months) {
  if (principal <= 0 || months <= 0) return 0;
  const monthly = annualRate / 100 / 12;
  if (monthly === 0) return principal / months;
  const growth = (1 + monthly) ** months;
  return principal * monthly * growth / (growth - 1);
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Same cash-flow DSCR the scoring service uses, with this process's thresholds. */
export function affordabilityFromInput(raw = {}) {
  const revenue = Math.max(num(raw.monthlyRevenue ?? raw.monthlyIncome), 0);
  let business;
  let household;
  if (raw.businessExpenses != null || raw.householdExpenses != null) {
    business = Math.max(num(raw.businessExpenses), 0);
    household = Math.max(num(raw.householdExpenses), 0);
  } else {
    const combined = Math.max(num(raw.monthlyExpenses), 0);
    business = Math.round(combined * 0.7 * 100) / 100;
    household = Math.round((combined - business) * 100) / 100;
  }
  const existing = Math.max(num(raw.existingMonthlyInstallments), 0);
  const rate = num(raw.annualInterestRate, num(process.env.DEFAULT_ANNUAL_RATE, 24));
  const principal = Math.max(num(raw.loanAmount), 0);
  const months = Math.round(num(raw.tenureMonths, 12));
  const proposed = emi(principal, rate, months);
  const available = revenue - business - household;
  const totalPayments = existing + proposed;
  const dscr = totalPayments <= 0 ? null : Math.round((available / totalPayments) * 100) / 100;
  const { highRiskBelow, comfortableAbove } = dscrThresholds();
  let band = 'review';
  let recommendation = 'Review';
  if (dscr != null && dscr < highRiskBelow) {
    band = 'high_risk';
    // Low DSCR flags the loan for review; it never auto-declines. A human decides.
    recommendation = 'Review';
  } else if (dscr != null && dscr > comfortableAbove) {
    band = 'comfortable';
    recommendation = 'Approve';
  }
  return {
    dscr,
    band,
    recommendation,
    flag: band === 'high_risk' ? 'DSCR_HIGH_RISK' : null,
    suggestion: band === 'high_risk' ? `DSCR is below ${highRiskBelow}. Consider a smaller loan or a longer tenure.` : null,
    highRiskBelow,
    comfortableAbove,
    operatingCashFlow: Math.round(available * 100) / 100,
    proposedEmi: Math.round(proposed * 100) / 100,
    totalLoanPayments: Math.round(totalPayments * 100) / 100,
  };
}
