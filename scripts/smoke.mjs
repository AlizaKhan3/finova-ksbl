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
assert(apiHealth.ai?.ok, 'scoring service is not up');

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
    consentAt: new Date().toISOString(),
  },
});
const appId = created.application._id;
assert(created.application.ai?.score >= 300, 'application was not scored');
assert(created.application.ai?.explanation?.lender, 'lender explanation missing');

if (apiHealth.flags?.docVerification) {
  for (const type of ['cnic_front', 'cnic_back']) {
    const body = new FormData();
    // Unique bytes per run: identical files across borrowers trip DUPLICATE_FILE_OTHER_BORROWER (by design).
    const nonce = crypto.getRandomValues(new Uint8Array(16));
    body.set('file', new Blob([Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...nonce, 0xff, 0xd9])], { type: 'image/jpeg' }), 'cnic.jpg');
    body.set('type', type);
    const response = await fetch(`${API}/api/applications/${appId}/documents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${borrower.token}` },
      body,
    });
    if (!response.ok) throw new Error(`upload ${type} failed ${response.status}`);
  }
}
const evidence = await call(API, `/api/applications/${appId}/evidence`, {
  method: 'POST',
  token: officer.token,
  body: { field: 'utilityOnTimeRate', source: 'utility_bills', note: 'Smoke bill check' },
});
let decision = await call(API, `/api/applications/${appId}/decision`, {
  method: 'POST',
  token: officer.token,
  body: { outcome: 'approved', notes: 'Smoke test approval.', overrideReason: 'Smoke file is still self-declared; officer accepts it for the test only.', annualInterestRate: 24, disburseNow: true },
});
if (!decision.loan && decision.approval) {
  const manager = await call(API, '/api/auth/login', { method: 'POST', body: { email: 'manager@finova.pk', password: 'Manager@123' } });
  decision = await call(API, `/api/approvals/${decision.approval._id}/approve`, {
    method: 'POST',
    token: manager.token,
    body: { note: 'Checker confirms the smoke recommendation.' },
  });
}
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

const whatIf = await call(API, '/api/what-if', {
  method: 'POST',
  token: borrower.token,
  body: {
    businessType: 'transport',
    businessAgeMonths: 18,
    monthlyIncome: 52000,
    incomeStability: 58,
    monthlyExpenses: 34000,
    mobileWalletTransactions: 20,
    mobileWalletVolume: 48000,
    utilityOnTimeRate: 100,
    existingDebt: 18000,
    pastRepaymentScore: 63,
    dependents: 3,
    loanAmount: 110000,
    tenureMonths: 12,
  },
});
assert(whatIf.result?.score >= 300, 'what-if did not score');

const pub = await call(API, '/api/public/verify?q=FIN-1002');
assert(pub.status === 'intact', `public verify FIN-1002 expected intact, got ${pub.status}`);
assert(pub.notice?.toLowerCase().includes('hash'), 'public verify missing hash-only notice');
assert(!JSON.stringify(pub).includes('Ayesha'), 'public verify leaked a name');
assert(!JSON.stringify(pub).includes('monthlyIncome'), 'public verify leaked financial fields');

// A decided file is frozen: evidence can no longer change it.
const lateEvidence = await fetch(`${API}/api/applications/${appId}/evidence`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officer.token}` },
  body: JSON.stringify({ field: 'pastRepaymentScore', source: 'bank_statement', note: 'Too late' }),
});
assert(lateEvidence.status === 409, `evidence after disbursement should be 409, got ${lateEvidence.status}`);
const evidenceEvent = evidence.audits.find((event) => event.eventType === 'evidence_verified');
assert(evidenceEvent, 'evidence was not anchored');
const evidenceCheck = await call(API, `/api/audit/${evidenceEvent._id}/verify`, { method: 'POST', token: officer.token });
assert(evidenceCheck.result.status === 'intact', 'evidence anchor did not verify');

const warnings = await call(API, '/api/warnings', { token: officer.token });
assert(Array.isArray(warnings.warnings), 'warnings missing');
const fairness = await call(API, '/api/fairness', { token: admin.token });
assert(fairness.model?.pairedCheck?.gap === 0, 'fairness gap is not 0');
assert(String(fairness.officerDecides || '').toLowerCase().includes('officer'), 'fairness missing human decision line');

const noToken = await fetch(`${API}/api/what-if`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
assert(noToken.status === 401, `what-if without token should be 401, got ${noToken.status}`);
const forbidden = await fetch(`${API}/api/fairness`, { headers: { Authorization: `Bearer ${borrower.token}` } });
assert(forbidden.status === 403, `borrower fairness should be 403, got ${forbidden.status}`);

const queue = await call(API, '/api/applications?q=FIN-1006', { token: officer.token });
const imran = queue.applications.find((app) => app.reference === 'FIN-1006');
assert(imran && imran.status === 'submitted' && imran.ai?.riskBand === 'Medium', `FIN-1006 should be a waiting Medium file, got ${imran?.status} ${imran?.ai?.riskBand}`);

console.log('Smoke test passed.');
console.log(`Portfolio disbursed=${portfolio.totals.disbursed} outstanding=${portfolio.totals.outstanding} rate=${portfolio.totals.repaymentRate}`);
