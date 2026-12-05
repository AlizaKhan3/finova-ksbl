import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { BUSINESS_TYPES, TENURES } from '../constants.js';
import { httpError, wrap } from '../http.js';
import { asInt, round2 } from '../money.js';
import { assess } from '../scoring.js';

const router = Router();
router.use(requireAuth);

router.post('/', wrap(async (req, res) => {
  const body = req.body || {};
  const businessType = String(body.businessType || 'other').toLowerCase();
  if (!BUSINESS_TYPES.includes(businessType)) throw httpError(400, 'Choose a business type.');
  const tenureMonths = asInt(body.tenureMonths);
  if (!TENURES.includes(tenureMonths)) throw httpError(400, 'Choose a tenure the desk offers.');
  const number = (key, min, max) => {
    const value = Number(body[key]);
    if (!Number.isFinite(value) || value < min || value > max) {
      throw httpError(400, `${key} must be between ${min} and ${max}.`);
    }
    return value;
  };
  const input = {
    businessType,
    businessAgeMonths: asInt(number('businessAgeMonths', 0, 600)),
    monthlyIncome: round2(number('monthlyIncome', 1000, 2000000)),
    incomeStability: asInt(number('incomeStability', 0, 100)),
    monthlyExpenses: round2(number('monthlyExpenses', 0, 2000000)),
    mobileWalletTransactions: asInt(number('mobileWalletTransactions', 0, 500)),
    mobileWalletVolume: round2(number('mobileWalletVolume', 0, 5000000)),
    utilityOnTimeRate: asInt(number('utilityOnTimeRate', 0, 100)),
    existingDebt: round2(number('existingDebt', 0, 5000000)),
    pastRepaymentScore: asInt(number('pastRepaymentScore', 0, 100)),
    dependents: asInt(number('dependents', 0, 20)),
    loanAmount: round2(number('loanAmount', 5000, 500000)),
    tenureMonths,
  };
  const result = await assess(input, { includePath: false, explain: false });
  res.json({ result });
}));

export default router;
