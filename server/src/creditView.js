function clamp(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function verified(evidence, ...keys) {
  return keys.some((key) => evidence?.[key]?.status === 'verified') ? 1 : 0;
}

export function creditView(record, affordability) {
  const declared = Math.max(Number(record.monthlyIncome) || 0, 1);
  const impliedWallet = Number(record.mobileWalletVolume || 0) / 1.6;
  const impliedUtility = Number(record.utilityOnTimeRate || 0) * 900;
  const gap = (implied) => Math.min(1, Math.abs(declared - implied) / declared);
  const gaps = [gap(impliedWallet), gap(impliedUtility)];
  const consistency = clamp(100 * (1 - gaps.reduce((sum, item) => sum + item, 0) / gaps.length));
  const triangulation = {
    consistency,
    calibration: 'to be validated',
    implied: { wallet: Math.round(impliedWallet), utility: Math.round(impliedUtility) },
    flag: consistency < 60 ? 'CONSISTENCY_FLAG' : null,
    note: 'Placeholder calibration. A large gap is a review flag. It does not change the score and it does not decline the file.',
  };
  const expenseRatio = Number(record.monthlyExpenses || 0) / declared;
  const dscr = Number(affordability?.dscr);
  const pillars = [
    { name: 'Capacity', weight: 35, score: clamp((Number(record.incomeStability) || 0) * 0.45 + (1 - Math.min(expenseRatio, 1.5) / 1.5) * 35 + (Number.isFinite(dscr) ? Math.min(dscr, 3) / 3 * 20 : 10)) },
    { name: 'Willingness', weight: 25, score: clamp((Number(record.utilityOnTimeRate) || 0) * 0.4 + Math.min(Number(record.mobileWalletTransactions) || 0, 40) + (Number(record.pastRepaymentScore) || 0) * 0.3) },
    { name: 'Stability', weight: 15, score: clamp(Math.min(Number(record.businessAgeMonths) || 0, 60) + (20 - Math.min(Number(record.dependents) || 0, 8) * 2)) },
    { name: 'Verification and consistency', weight: 15, score: clamp(consistency * 0.7 + (record.docStatus === 'verified' ? 30 : 0)) },
    { name: 'Loan structure', weight: 10, score: clamp(70 - Math.min((Number(record.loanAmount) || 0) / declared, 12) * 4) },
  ];
  const parts = [
    ['Income', 25, verified(record.evidence, 'monthlyIncome', 'monthlyRevenue')],
    ['Expenses', 15, verified(record.evidence, 'monthlyExpenses', 'businessExpenses')],
    ['Wallet', 15, verified(record.evidence, 'mobileWalletVolume', 'mobileWalletTransactions')],
    ['Utility', 15, verified(record.evidence, 'utilityOnTimeRate')],
    ['Existing debt', 10, verified(record.evidence, 'existingDebt')],
    ['Past repayment', 10, verified(record.evidence, 'pastRepaymentScore')],
    ['Business age', 10, verified(record.evidence, 'businessAgeMonths')],
  ];
  const weight = parts.reduce((sum, row) => sum + row[1], 0);
  const earned = parts.reduce((sum, row) => sum + row[1] * row[2], 0);
  const percent = Math.round((1000 * earned) / weight) / 10;
  return {
    triangulation,
    pillars,
    confidenceBreakdown: {
      percent,
      band: percent >= 75 ? 'High' : percent >= 50 ? 'Medium' : 'Low',
      parts: parts.map(([label, partWeight, value]) => ({ label, weight: partWeight, verified: Boolean(value) })),
      note: 'Spec weights. The desk gate still uses the model-feature confidence already stored on the score.',
    },
  };
}
