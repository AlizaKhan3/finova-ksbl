const API = process.env.API || 'http://127.0.0.1:4318';
const AI = process.env.AI || 'http://127.0.0.1:4319';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function call(base, path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${method} ${path} -> ${response.status} ${data.error || ''}`);
  return data;
}

const health = await call(AI, '/health');
assert(health.ok, 'AI health failed');
assert(health.llmProvider === 'gemini', `expected default provider gemini, got ${health.llmProvider}`);

const strong = await call(AI, '/assess', {
  method: 'POST',
  body: {
    monthlyIncome: 140000,
    incomeStability: 95,
    monthlyExpenses: 45000,
    mobileWalletTransactions: 60,
    mobileWalletVolume: 300000,
    utilityOnTimeRate: 98,
    existingDebt: 5000,
    pastRepaymentScore: 96,
    dependents: 1,
    businessAgeMonths: 90,
    loanAmount: 80000,
    tenureMonths: 12,
    businessType: 'retail',
  },
});
const weak = await call(AI, '/assess', {
  method: 'POST',
  body: {
    monthlyIncome: 25000,
    incomeStability: 30,
    monthlyExpenses: 24000,
    mobileWalletTransactions: 2,
    mobileWalletVolume: 4000,
    utilityOnTimeRate: 35,
    existingDebt: 40000,
    pastRepaymentScore: 25,
    dependents: 6,
    businessAgeMonths: 4,
    loanAmount: 180000,
    tenureMonths: 24,
    businessType: 'agriculture',
  },
});
assert(strong.score > weak.score, `expected strong score ${strong.score} > weak score ${weak.score}`);
assert(strong.explanation?.borrower && strong.explanation?.borrowerUrdu, 'explanation missing English or Urdu');
assert(['template', 'template_fallback', 'llm'].includes(strong.explanation.source), 'bad explanation source');
console.log(`AI scores strong=${strong.score} (${strong.riskBand}) weak=${weak.score} (${weak.riskBand}) source=${strong.explanation.source}`);

const apiHealth = await call(API, '/api/health');
assert(apiHealth.mongo === 'up', 'mongo is not up');

const officer = await call(API, '/api/auth/login', { method: 'POST', body: { email: 'officer@finova.pk', password: 'Officer@123' } });
const borrower = await call(API, '/api/auth/login', { method: 'POST', body: { email: 'borrower@finova.pk', password: 'Borrower@123' } });
const admin = await call(API, '/api/auth/login', { method: 'POST', body: { email: 'admin@finova.pk', password: 'Admin@123' } });

const created = await call(API, '/api/applications', {
  method: 'POST',
  token: borrower.token,
  body: {
    phone: '0300-1112233',
    city: 'Karachi',
    businessType: 'services',
    businessAgeMonths: 30,
    monthlyIncome: 68000,
    incomeStability: 74,
    monthlyExpenses: 36000,
    mobileWalletTransactions: 28,
    mobileWalletVolume: 80000,
    utilityOnTimeRate: 86,
    existingDebt: 9000,
    pastRepaymentScore: 80,
    dependents: 2,
    loanAmount: 70000,
    tenureMonths: 12,
    purpose: 'Smoke test: a second sewing machine for wedding-season orders.',
  },
});
const appId = created.application._id;
assert(created.application.ai?.score >= 300, 'application was not scored');
assert(created.application.ai?.explanation?.lender, 'lender explanation missing');

const decision = await call(API, `/api/applications/${appId}/decision`, {
  method: 'POST',
  token: officer.token,
  body: { outcome: 'approved', notes: 'Smoke test approval.', annualInterestRate: 24, disburseNow: true },
});
assert(decision.loan?.installments?.length === 12, 'schedule was not created');
assert(decision.application.status === 'disbursed', 'application was not marked disbursed');

const first = decision.loan.installments[0];
const paid = await call(API, `/api/loans/${decision.loan._id}/repayments`, {
  method: 'POST',
  token: officer.token,
  body: { installmentId: first._id, amount: first.amountDue, paidAt: new Date().toISOString() },
});
assert(paid.loan.installments[0].status === 'on_time' || paid.loan.installments[0].status === 'late', 'payment status missing');

const audits = await call(API, `/api/audit?applicationId=${appId}`, { token: admin.token });
assert(audits.events.length >= 3, `expected submit, decision, disburse, repayment; got ${audits.events.length}`);
const submitted = audits.events.find((event) => event.eventType === 'application_submitted');
const intact = await call(API, `/api/audit/${submitted._id}/verify`, { method: 'POST', token: officer.token });
assert(intact.result.status === 'intact', `expected intact, got ${intact.result.status}: ${intact.result.summary}`);

const tampered = await call(API, `/api/audit/${submitted._id}/demo-tamper`, { method: 'POST', token: admin.token });
assert(tampered.result.status === 'tampered', `expected tampered, got ${tampered.result.status}`);
const restored = await call(API, `/api/audit/${submitted._id}/demo-restore`, { method: 'POST', token: admin.token });
assert(restored.result.status === 'intact', `expected restored intact, got ${restored.result.status}`);

const portfolio = await call(API, '/api/portfolio', { token: admin.token });
assert(portfolio.totals.disbursed > 0, 'portfolio disbursed is empty');
assert(portfolio.risk.some((row) => row.count > 0), 'risk chart is empty');

const srv = await import('../server/src/mongoUri.js');
const atlas = srv.classifyMongoUri('mongodb+srv://user:pass@cluster0.example.mongodb.net/finova?retryWrites=true&w=majority');
assert(atlas.scheme === 'srv' && atlas.local === false && atlas.hosts[0] === 'cluster0.example.mongodb.net', 'Atlas URI was not accepted');
assert(atlas.database === 'finova', 'named database was not kept');
const fromLegacy = srv.classifyMongoUri(undefined, {
  MONGODB_URI: 'mongodb+srv://user:pass@cluster0.example.mongodb.net/?retryWrites=true&w=majority',
});
assert(fromLegacy.source === 'MONGODB_URI', 'MONGODB_URI should be used when MONGO_URI is empty');
assert(fromLegacy.uri === 'mongodb+srv://user:pass@cluster0.example.mongodb.net/finova?retryWrites=true&w=majority', `database was not inserted: ${fromLegacy.uri}`);
const preferred = srv.classifyMongoUri(undefined, {
  MONGO_URI: 'mongodb://127.0.0.1:27017/custom',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster0.example.mongodb.net/',
});
assert(preferred.source === 'MONGO_URI' && preferred.uri.endsWith('/custom') && preferred.database === 'custom', 'MONGO_URI should win over MONGODB_URI');
const bare = srv.classifyMongoUri('mongodb://10.0.0.8:27017');
assert(bare.uri === 'mongodb://10.0.0.8:27017/finova' && bare.database === 'finova', 'missing database name was not added');
let rejected = false;
try { srv.classifyMongoUri('postgres://localhost/finova'); } catch { rejected = true; }
assert(rejected, 'bad scheme should be rejected');

console.log('Smoke test passed.');
console.log(`Portfolio disbursed=${portfolio.totals.disbursed} outstanding=${portfolio.totals.outstanding} rate=${portfolio.totals.repaymentRate}`);
