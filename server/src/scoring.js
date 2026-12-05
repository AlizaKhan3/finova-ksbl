import './env.js';
import { affordabilityFromInput } from './dscr.js';

const AI_URL = () => process.env.AI_SERVICE_URL || 'http://127.0.0.1:4319';

export async function waitForAi(timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${AI_URL()}/health`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return true;
    } catch {
      // service still booting
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return false;
}

export async function getModelCard() {
  try {
    const response = await fetch(`${AI_URL()}/model`, { signal: AbortSignal.timeout(2000) });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function getFairnessReport() {
  try {
    const response = await fetch(`${AI_URL()}/fairness`, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function assess(input, options = {}) {
  const includePath = options.includePath !== false;
  const explain = options.explain !== false;
  try {
    const response = await fetch(`${AI_URL()}/assess`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, includePath, explain }),
      signal: AbortSignal.timeout(Number(process.env.AI_TIMEOUT_MS || 20000)),
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(text.slice(0, 180) || `AI service returned ${response.status}`);
    }
    const data = await response.json();
    return {
      score: data.score,
      probabilityGood: data.probabilityGood,
      riskBand: data.riskBand,
      recommendation: data.recommendation,
      factors: data.factors || [],
      modelVersion: data.modelVersion,
      explanation: data.explanation,
      pathToApproval: data.pathToApproval || null,
      affordability: data.affordability || null,
      expansion: data.expansion || null,
      dataConfidence: data.dataConfidence || null,
      modelRecommendation: data.modelRecommendation || data.recommendation,
      scorer: 'ai-service',
    };
  } catch (error) {
    console.warn(`Scoring service unavailable (${error.message}). Using the local points fallback.`);
    return localFallback(input, error.message);
  }
}

function localFallback(input, reason) {
  const income = Math.max(Number(input.monthlyIncome) || 1, 1);
  const expenseRatio = (Number(input.monthlyExpenses) || 0) / income;
  const dti = (Number(input.existingDebt) || 0) / income;
  const lti = (Number(input.loanAmount) || 0) / income;
  const parts = [
    ['monthly_income', 'Monthly income', _pkr(income), clamp((income - 50000) / 1500, -30, 70)],
    ['income_stability', 'Income stability', `${input.incomeStability} / 100`, ((Number(input.incomeStability) || 0) - 55) * 1.1],
    ['expense_ratio', 'Spending vs income', `${Math.round(expenseRatio * 100)}% of income`, (0.55 - expenseRatio) * 120],
    ['wallet_transactions', 'Mobile wallet activity', `${input.mobileWalletTransactions} transfers / month`, Math.min(30, (Number(input.mobileWalletTransactions) || 0) * 0.6)],
    ['utility_on_time', 'Utility bill history', `${input.utilityOnTimeRate}% on time`, ((Number(input.utilityOnTimeRate) || 0) - 60) * 1.1],
    ['debt_to_income', 'Existing debt vs income', `${Math.round(dti * 100)}% of monthly income`, -Math.max(0, dti - 0.15) * 180],
    ['past_repayment', 'Past repayment', `${input.pastRepaymentScore} / 100`, ((Number(input.pastRepaymentScore) || 0) - 55) * 1.3],
    ['dependents', 'Dependents', String(input.dependents), -Math.max(0, (Number(input.dependents) || 0) - 2) * 8],
    ['business_age_months', 'Time in business', `${input.businessAgeMonths} months`, Math.min(24, (Number(input.businessAgeMonths) || 0) / 3)],
    ['loan_to_income', 'Loan size vs income', `${lti.toFixed(1)}× monthly income`, -Math.max(0, lti - 2) * 22],
    ['tenure_months', 'Requested tenure', `${input.tenureMonths} months`, -Math.max(0, (Number(input.tenureMonths) || 0) - 12)],
  ];
  const score = clamp(Math.round(560 + parts.reduce((sum, row) => sum + row[3], 0)), 300, 900);
  const abs = parts.reduce((sum, row) => sum + Math.abs(row[3]), 0) || 1;
  const factors = parts
    .map(([key, label, display, points]) => ({
      key,
      label,
      display,
      value: round(points),
      contribution: round(points / 40),
      direction: points > 1 ? 'supports' : points < -1 ? 'weakens' : 'neutral',
      impactPct: round((Math.abs(points) / abs) * 100),
    }))
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  let riskBand = 'Medium';
  let recommendation = 'Review';
  if (score >= 700) {
    riskBand = 'Low';
    recommendation = 'Approve';
  } else if (score < 540) {
    riskBand = 'High';
    recommendation = 'Decline';
  }
  const probabilityGood = round((score - 300) / 600);
  const top = factors[0];
  return {
    score,
    probabilityGood,
    riskBand,
    recommendation,
    factors,
    modelVersion: 'finova-points-fallback-1',
    scorer: 'fallback',
    pathToApproval: null,
    affordability: affordabilityFromInput(input),
    explanation: {
      lender: `The scoring service was offline, so this ${score} (${riskBand} risk) score is a transparent points fallback, not the trained model. Recommendation: ${recommendation}. The largest factor is ${top?.label || 'income'}. Start the FastAPI service to use the logistic regression.`,
      borrower: `Your provisional score is ${score} out of 900. A loan officer will review the application. This number used a backup formula because the scoring service was not reachable.`,
      borrowerUrdu: `آپ کا عارضی اسکور 900 میں سے ${score} ہے۔ لون آفیسر درخواست دیکھے گا۔ اسکورنگ سروس اس وقت دستیاب نہیں تھی۔`,
      source: 'template_fallback',
      provider: 'template',
      note: reason,
    },
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}

function _pkr(amount) {
  return `PKR ${Math.round(amount).toLocaleString('en-PK')}`;
}
