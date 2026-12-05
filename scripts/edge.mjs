const API = process.env.API || 'http://127.0.0.1:4318';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function raw(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

const health = await raw('/api/health');
assert(health.data.mongo === 'up', 'mongo down');

const dup = await raw('/api/auth/register', {
  method: 'POST',
  body: { name: 'Ayesha Khan', email: 'borrower@finova.pk', password: 'Borrower@123', phone: '0300-1112233', city: 'Karachi' },
});
assert(dup.status === 409, `duplicate email expected 409, got ${dup.status}`);

const officer = await raw('/api/auth/login', { method: 'POST', body: { email: 'officer@finova.pk', password: 'Officer@123' } });
const borrower = await raw('/api/auth/login', { method: 'POST', body: { email: 'borrower@finova.pk', password: 'Borrower@123' } });
const token = borrower.data.token;
const base = {
  phone: '0300-1112233',
  city: 'Karachi',
  businessType: 'tailoring',
  businessAgeMonths: 24,
  monthlyIncome: 60000,
  incomeStability: 70,
  monthlyExpenses: 80000,
  mobileWalletTransactions: 10,
  mobileWalletVolume: 20000,
  utilityOnTimeRate: 80,
  existingDebt: 0,
  pastRepaymentScore: 70,
  dependents: 1,
  loanAmount: 20000,
  tenureMonths: 12,
  purpose: 'A second machine for the shop.',
  consentAt: new Date().toISOString(),
};

const tenure = await raw('/api/applications', { method: 'POST', token, body: { ...base, tenureMonths: 7 } });
assert(tenure.status === 400 && /tenure/i.test(tenure.data.error), `tenure 7 expected 400, got ${tenure.status} ${tenure.data.error}`);

const nan = await raw('/api/applications', { method: 'POST', token, body: { ...base, monthlyIncome: 'nope' } });
assert(nan.status === 400 && /monthlyIncome/i.test(nan.data.error), `bad income expected 400 naming the field, got ${nan.status}`);

const young = await raw('/api/applications', { method: 'POST', token, body: { ...base, businessAgeMonths: 0, monthlyExpenses: 20000 } });
assert(young.status === 201, `age 0 should be accepted, got ${young.status} ${young.data.error}`);

const heavy = await raw('/api/applications', { method: 'POST', token, body: { ...base, monthlyExpenses: 90000 } });
assert(heavy.status === 201, `expenses above income should be accepted, got ${heavy.status} ${heavy.data.error}`);
assert(heavy.data.application?.ai?.triangulation, 'triangulation missing');
assert(heavy.data.application?.ai?.pillars?.length === 5, 'pillars missing');

const queue = await raw('/api/applications?q=FIN-1006', { token: officer.data.token });
const imran = queue.data.applications.find((app) => app.reference === 'FIN-1006');
const hidden = await raw(`/api/applications/${imran._id}`, { token });
assert(hidden.status === 404, `other borrower's file should be 404, got ${hidden.status}`);

const short = await raw('/api/public/verify?q=ab');
assert(short.status === 400, `short verify query expected 400, got ${short.status}`);

if (health.data.flags?.makerChecker) {
  const proposed = await raw(`/api/applications/${imran._id}/decision`, {
    method: 'POST',
    token: officer.data.token,
    body: { outcome: 'approved', notes: 'Edge-case proposal for the checker.', annualInterestRate: 24, disburseNow: false },
  });
  assert(proposed.status === 201, `proposal expected 201, got ${proposed.status} ${proposed.data.error}`);
  const self = await raw(`/api/approvals/${proposed.data.approval._id}/approve`, {
    method: 'POST',
    token: officer.data.token,
    body: { note: 'Maker must not pass.' },
  });
  assert(self.status === 409 && self.data.code === 'SELF_APPROVAL_FORBIDDEN', `self approval ${self.status} ${self.data.code}`);
  const manager = await raw('/api/auth/login', { method: 'POST', body: { email: 'manager@finova.pk', password: 'Manager@123' } });
  const rejected = await raw(`/api/approvals/${proposed.data.approval._id}/reject`, {
    method: 'POST',
    token: manager.data.token,
    body: { note: 'Send this back for another look.' },
  });
  assert(rejected.status === 200, `reject expected 200, got ${rejected.status} ${rejected.data.error}`);
}

console.log('Edge checks passed.');
