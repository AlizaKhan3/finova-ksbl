// API-level edge cases from the spec checklist. Runs without a browser.
import { test, expect } from '@playwright/test';
import { call, submit, appByRef, appDetail, tokens, baseApplication, loadTokens } from './helpers.js';

test.beforeAll(async () => { await loadTokens(); });

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

test.describe('auth', () => {
  test('duplicate email register → 409', async ({ request }) => {
    const r = await call(request, 'POST', '/api/auth/register', {
      body: { name: 'Ayesha Khan', email: 'BORROWER@finova.pk', password: 'Borrower@123', phone: '0300-1112233', city: 'Karachi' },
    });
    expect(r.status).toBe(409);
  });

  test('register validation: short password / bad email → 400', async ({ request }) => {
    expect((await call(request, 'POST', '/api/auth/register', { body: { name: 'Test', email: 'nope', password: 'Password1' } })).status).toBe(400);
    expect((await call(request, 'POST', '/api/auth/register', { body: { name: 'Test', email: `x${Date.now()}@t.pk`, password: 'short' } })).status).toBe(400);
  });

  test('wrong password → 401', async ({ request }) => {
    const r = await call(request, 'POST', '/api/auth/login', { body: { email: 'officer@finova.pk', password: 'wrong-password' } });
    expect(r.status).toBe(401);
  });

  test('borrower cannot read another borrower\'s application / loan', async ({ request }) => {
    const other = await appByRef(request, 'FIN-1006');
    const r = await call(request, 'GET', `/api/applications/${other._id}`, { role: 'borrower' });
    expect([403, 404]).toContain(r.status);
    const fin1001 = await appByRef(request, 'FIN-1001');
    const loan = await call(request, 'GET', `/api/loans/${fin1001.loan}`, { role: 'borrower' });
    expect([403, 404]).toContain(loan.status);
    const docs = await call(request, 'GET', `/api/applications/${other._id}/documents`, { role: 'borrower' });
    expect([403, 404]).toContain(docs.status);
    // list endpoint only returns own files
    const list = await call(request, 'GET', '/api/applications', { role: 'borrower' });
    expect(list.data.applications.every((a) => a.borrower?.email === 'borrower@finova.pk')).toBe(true);
  });

  test('missing / garbage / forged JWT → 401', async ({ request }) => {
    expect((await call(request, 'GET', '/api/auth/me')).status).toBe(401);
    expect((await call(request, 'GET', '/api/auth/me', { token: 'not.a.jwt' })).status).toBe(401);
    const [h, p] = tokens().admin.token.split('.');
    expect((await call(request, 'GET', '/api/auth/me', { token: `${h}.${p}.invalidsignature` })).status).toBe(401);
    // alg=none token claiming admin
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: tokens().admin.id, role: 'admin' })).toString('base64url')}.`;
    expect((await call(request, 'GET', '/api/applications', { token: none })).status).toBe(401);
    // payload tampered to elevate borrower → admin keeps original signature
    const [bh, , bs] = tokens().borrower.token.split('.');
    const elevated = Buffer.from(JSON.stringify({ sub: tokens().borrower.id, role: 'admin' })).toString('base64url');
    expect((await call(request, 'GET', '/api/security-events', { token: `${bh}.${elevated}.${bs}` })).status).toBe(401);
  });

  test('wrong role → 403', async ({ request }) => {
    const app = await appByRef(request, 'FIN-1006');
    expect((await call(request, 'POST', `/api/applications/${app._id}/decision`, { role: 'borrower', body: { outcome: 'approved' } })).status).toBe(403);
    expect((await call(request, 'POST', '/api/applications', { role: 'officer', body: baseApplication() })).status).toBe(403);
    expect((await call(request, 'GET', '/api/approvals', { role: 'borrower' })).status).toBe(403);
    expect((await call(request, 'GET', '/api/security-events', { role: 'officer' })).status).toBe(403);
    expect((await call(request, 'GET', '/api/audit', { role: 'borrower' })).status).toBe(403);
    const fin1002 = await appByRef(request, 'FIN-1002');
    expect((await call(request, 'POST', `/api/loans/${fin1002.loan}/repayments`, { role: 'borrower', body: { installmentId: 4 } })).status).toBe(403);
  });
});

test.describe('application validation', () => {
  for (const [field, value] of [['monthlyIncome', 'nope'], ['monthlyExpenses', 'NaN'], ['dependents', 'abc'], ['loanAmount', 'Infinity']]) {
    test(`${field}=${value} → 400 naming the field`, async ({ request }) => {
      const r = await submit(request, { [field]: value });
      expect(r.status).toBe(400);
      expect(r.data.error).toContain(field);
    });
  }

  test('tenure 7 → 400', async ({ request }) => {
    const r = await submit(request, { tenureMonths: 7 });
    expect(r.status).toBe(400);
    expect(r.data.error).toMatch(/tenure/i);
  });

  for (const amount of [4999, 500001]) {
    test(`loanAmount ${amount} → 400`, async ({ request }) => {
      const r = await submit(request, { loanAmount: amount });
      expect(r.status).toBe(400);
      expect(r.data.error).toContain('loanAmount');
    });
  }

  test('loanAmount boundaries 5,000 and 500,000 accepted', async ({ request }) => {
    expect((await submit(request, { loanAmount: 5000 })).status).toBe(201);
    expect((await submit(request, { loanAmount: 500000 })).status).toBe(201);
  });

  test('purpose < 8 chars → 400', async ({ request }) => {
    const r = await submit(request, { purpose: 'Shop' });
    expect(r.status).toBe(400);
    expect(r.data.error).toMatch(/purpose/i);
  });

  test('missing consent → 400', async ({ request }) => {
    const r = await submit(request, { consentAt: undefined });
    expect(r.status).toBe(400);
  });

  test('expenses > income accepted', async ({ request }) => {
    const r = await submit(request, { monthlyIncome: 60000, monthlyExpenses: 90000 });
    expect(r.status).toBe(201);
  });

  test('businessAgeMonths 0 accepted', async ({ request }) => {
    const r = await submit(request, { businessAgeMonths: 0 });
    expect(r.status).toBe(201);
    expect(r.data.application.businessAgeMonths).toBe(0);
  });

  test('blank required numeric field is rejected, not coerced to 0', async ({ request }) => {
    // Bug: Number('') === 0, so a blank businessAgeMonths/dependents/existingDebt silently becomes 0.
    test.fail(true, 'cleanApplicationInput coerces "" / null to 0 instead of 400 for required numeric fields');
    const r = await submit(request, { businessAgeMonths: '' });
    expect(r.status).toBe(400);
  });

  test('two pending applications from the same borrower allowed', async ({ request }) => {
    const a = await submit(request, { purpose: 'First of two pending files.' });
    const b = await submit(request, { purpose: 'Second of two pending files.' });
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(a.data.application.reference).not.toBe(b.data.application.reference);
  });

  test('concurrent submissions both succeed with distinct references', async ({ request }) => {
    // Bug: reference = FIN-(1001 + countDocuments()) is racy; parallel submits collide on the unique index → 409.
    test.fail(true, 'reference generation is count-based and races under concurrent submits (409 "That record already exists.")');
    const results = await Promise.all([0, 1, 2].map((i) => submit(request, { purpose: `Concurrent submit number ${i}.` })));
    expect(results.map((r) => r.status)).toEqual([201, 201, 201]);
  });
});

test.describe('scoring', () => {
  const profiles = [
    { name: 'strong', monthlyIncome: 200000, monthlyExpenses: 40000, pastRepaymentScore: 95, utilityOnTimeRate: 100, incomeStability: 95, mobileWalletTransactions: 200, mobileWalletVolume: 400000, loanAmount: 20000, businessAgeMonths: 120 },
    { name: 'middling' },
    { name: 'weak', monthlyIncome: 15000, monthlyExpenses: 30000, pastRepaymentScore: 5, utilityOnTimeRate: 10, incomeStability: 5, mobileWalletTransactions: 0, mobileWalletVolume: 0, existingDebt: 400000, loanAmount: 300000, dependents: 9, businessAgeMonths: 0 },
  ];

  const expected = (score) => (score >= 700 ? ['Low', 'Approve'] : score >= 540 ? ['Medium', 'Review'] : ['High', 'Decline']);

  for (const { name, ...profile } of profiles) {
    test(`score is integer 300–900 with consistent band/recommendation (${name})`, async ({ request }) => {
      const r = await submit(request, { ...profile, purpose: `Scoring profile ${name}.` });
      expect(r.status).toBe(201);
      const ai = r.data.application.ai;
      expect(Number.isInteger(ai.score)).toBe(true);
      expect(ai.score).toBeGreaterThanOrEqual(300);
      expect(ai.score).toBeLessThanOrEqual(900);
      const [band, rec] = expected(ai.score);
      expect(ai.riskBand).toBe(band);
      expect(ai.modelRecommendation || ai.recommendation).toBe(rec);
      // desk recommendation may tighten (e.g. "Further verification required") but never loosen
      if (rec !== 'Approve') expect(ai.recommendation).not.toBe('Approve');
    });
  }

  test('seeded scores are consistent', async ({ request }) => {
    const { data } = await call(request, 'GET', '/api/applications', { role: 'officer' });
    for (const app of data.applications.filter((a) => /^FIN-100\d$/.test(a.reference))) {
      const [band] = expected(app.ai.score);
      expect(app.ai.riskBand, app.reference).toBe(band);
    }
  });

  test('what-if returns a score and is never saved', async ({ request }) => {
    const before = (await call(request, 'GET', '/api/applications', { role: 'borrower' })).data.applications.length;
    const auditBefore = (await call(request, 'GET', '/api/audit', { role: 'admin' })).data.events.length;
    const { purpose, consentAt, phone, city, ...input } = baseApplication();
    const r = await call(request, 'POST', '/api/what-if', { role: 'borrower', body: input });
    expect(r.status).toBe(200);
    expect(Number.isInteger(r.data.result.score)).toBe(true);
    const bad = await call(request, 'POST', '/api/what-if', { role: 'borrower', body: { ...input, tenureMonths: 7 } });
    expect(bad.status).toBe(400);
    const after = (await call(request, 'GET', '/api/applications', { role: 'borrower' })).data.applications.length;
    const auditAfter = (await call(request, 'GET', '/api/audit', { role: 'admin' })).data.events.length;
    expect(after).toBe(before);
    expect(auditAfter).toBe(auditBefore);
  });

  test('what-if requires auth', async ({ request }) => {
    expect((await call(request, 'POST', '/api/what-if', { body: {} })).status).toBe(401);
  });
});

test.describe('repayments', () => {
  test('pay before disbursement → 400', async ({ request }) => {
    const fin1005 = await appByRef(request, 'FIN-1005'); // seeded approved, not disbursed
    const r = await call(request, 'POST', `/api/loans/${fin1005.loan}/repayments`, { role: 'officer', body: { installmentId: 1 } });
    expect(r.status).toBe(400);
    expect(r.data.error).toMatch(/Disburse/i);
  });

  test('pay already-paid installment → 400', async ({ request }) => {
    const fin1002 = await appByRef(request, 'FIN-1002');
    const r = await call(request, 'POST', `/api/loans/${fin1002.loan}/repayments`, { role: 'officer', body: { installmentId: 1 } });
    expect(r.status).toBe(400);
    expect(r.data.error).toMatch(/already paid/i);
  });

  test('overpay > remaining + 0.50 → 400; zero/negative → 400; unknown installment → 404', async ({ request }) => {
    const fin1002 = await appByRef(request, 'FIN-1002');
    const { data } = await call(request, 'GET', `/api/loans/${fin1002.loan}`, { role: 'officer' });
    const open = data.loan.installments.find((i) => !['on_time', 'late'].includes(i.status));
    const remaining = open.amountDue - (open.amountPaid || 0);
    const over = await call(request, 'POST', `/api/loans/${fin1002.loan}/repayments`, { role: 'officer', body: { installmentId: open.number, amount: remaining + 0.51 } });
    expect(over.status).toBe(400);
    expect((await call(request, 'POST', `/api/loans/${fin1002.loan}/repayments`, { role: 'officer', body: { installmentId: open.number, amount: 0 } })).status).toBe(400);
    expect((await call(request, 'POST', `/api/loans/${fin1002.loan}/repayments`, { role: 'officer', body: { installmentId: open.number, amount: -10 } })).status).toBe(400);
    expect((await call(request, 'POST', `/api/loans/${fin1002.loan}/repayments`, { role: 'officer', body: { installmentId: 999 } })).status).toBe(404);
  });

  test('non-numeric amount → 400', async ({ request }) => {
    // Bug: round2('abc') → NaN; NaN <= 0 and NaN > 0.5 are both false, so the payment may be recorded with NaN.
    const fin1002 = await appByRef(request, 'FIN-1002');
    const { data } = await call(request, 'GET', `/api/loans/${fin1002.loan}`, { role: 'officer' });
    const open = data.loan.installments.find((i) => !['on_time', 'late'].includes(i.status));
    const r = await call(request, 'POST', `/api/loans/${fin1002.loan}/repayments`, { role: 'officer', body: { installmentId: open.number, amount: 'abc' } });
    expect(r.status).toBe(400);
  });

  test('partial then full payment updates statuses', async ({ request }) => {
    const fin1002 = await appByRef(request, 'FIN-1002');
    const url = `/api/loans/${fin1002.loan}`;
    const loan0 = (await call(request, 'GET', url, { role: 'officer' })).data.loan;
    const open = loan0.installments.find((i) => !['on_time', 'late', 'partial'].includes(i.status));
    const remaining = open.amountDue - (open.amountPaid || 0);
    const partial = await call(request, 'POST', `${url}/repayments`, { role: 'officer', body: { installmentId: open.number, amount: 100 } });
    expect(partial.status).toBe(200);
    const afterPartial = partial.data.loan.installments.find((i) => i.number === open.number);
    expect(afterPartial.status).toBe('partial');
    expect(afterPartial.amountPaid).toBeCloseTo((open.amountPaid || 0) + 100, 2);
    expect(partial.data.loan.totalPaid).toBeCloseTo(loan0.totalPaid + 100, 2);
    const full = await call(request, 'POST', `${url}/repayments`, { role: 'officer', body: { installmentId: open.number } });
    expect(full.status).toBe(200);
    const afterFull = full.data.loan.installments.find((i) => i.number === open.number);
    expect(['on_time', 'late']).toContain(afterFull.status);
    expect(afterFull.amountPaid).toBeCloseTo(open.amountDue, 1);
    expect(full.data.loan.totalPaid).toBeCloseTo(loan0.totalPaid + remaining, 1);
    // paying it again is now refused
    expect((await call(request, 'POST', `${url}/repayments`, { role: 'officer', body: { installmentId: open.number } })).status).toBe(400);
  });
});

test.describe('maker-checker', () => {
  test.describe.configure({ mode: 'serial' });
  let fin1006Approval;

  test('flags are on', async ({ request }) => {
    const health = await call(request, 'GET', '/api/health');
    expect(health.data.flags).toEqual({ makerChecker: true, docVerification: true });
  });

  test('officer proposal on FIN-1006 → 201, duplicate → 409 PROPOSAL_ALREADY_PENDING', async ({ request }) => {
    const app = await appByRef(request, 'FIN-1006');
    const body = { outcome: 'approved', notes: 'Proposal from the e2e suite.', annualInterestRate: 24 };
    const first = await call(request, 'POST', `/api/applications/${app._id}/decision`, { role: 'officer', body });
    expect(first.status).toBe(201);
    fin1006Approval = first.data.approval;
    expect(fin1006Approval.tierRequired).toBe('manager'); // 110,000 > 100,000 cap
    expect(first.data.application.status).toBe('pending_approval');
    const dup = await call(request, 'POST', `/api/applications/${app._id}/decision`, { role: 'officer', body });
    expect(dup.status).toBe(409);
    expect(dup.data.code).toBe('PROPOSAL_ALREADY_PENDING');
  });

  test('maker approving own proposal → 409 SELF_APPROVAL_FORBIDDEN', async ({ request }) => {
    const r = await call(request, 'POST', `/api/approvals/${fin1006Approval._id}/approve`, { role: 'officer', body: { note: 'Approving my own proposal.' } });
    expect(r.status).toBe(409);
    expect(r.data.code).toBe('SELF_APPROVAL_FORBIDDEN');
  });

  test('checker reject without 8+ char note → 400', async ({ request }) => {
    for (const note of [undefined, '', 'too short']) {
      if (note === 'too short') continue; // 9 chars is valid; keep list explicit
      const r = await call(request, 'POST', `/api/approvals/${fin1006Approval._id}/reject`, { role: 'manager', body: { note } });
      expect(r.status).toBe(400);
      expect(r.data.code).toBe('NOTE_REQUIRED');
    }
    const r = await call(request, 'POST', `/api/approvals/${fin1006Approval._id}/reject`, { role: 'manager', body: { note: 'nope   ' } });
    expect(r.status).toBe(400);
  });

  test('manager approves FIN-1006 → executed, application approved, loan created (not disbursed)', async ({ request }) => {
    const r = await call(request, 'POST', `/api/approvals/${fin1006Approval._id}/approve`, { role: 'manager', body: { note: 'Manager confirms the officer recommendation.' } });
    expect(r.status).toBe(200);
    expect(r.data.approval.status).toBe('executed');
    const app = await appByRef(request, 'FIN-1006');
    expect(app.status).toBe('approved');
    expect(app.loan).toBeTruthy();
    // second approve on the same proposal
    const again = await call(request, 'POST', `/api/approvals/${fin1006Approval._id}/approve`, { role: 'admin', body: { note: 'Second approval attempt.' } });
    expect(again.status).toBe(409);
    expect(again.data.code).toBe('ALREADY_RESOLVED');
  });

  test('disburse goes through maker-checker; maker cannot self-approve it', async ({ request }) => {
    const app = await appByRef(request, 'FIN-1006');
    const r = await call(request, 'POST', `/api/loans/${app.loan}/disburse`, { role: 'officer', body: { note: 'Ready to disburse.' } });
    expect(r.status).toBe(201);
    expect(r.data.approval.action).toBe('loan_disburse');
    const dup = await call(request, 'POST', `/api/loans/${app.loan}/disburse`, { role: 'officer', body: {} });
    expect(dup.status).toBe(409);
    const self = await call(request, 'POST', `/api/approvals/${r.data.approval._id}/approve`, { role: 'officer', body: { note: 'self approve the payout' } });
    expect(self.status).toBe(409);
    expect(self.data.code).toBe('SELF_APPROVAL_FORBIDDEN');
  });

  test('decline override without reason → 400; with reason → manager-tier proposal', async ({ request }) => {
    const app = await appByRef(request, 'FIN-1007'); // desk rec "Further verification required", 500,000
    const noReason = await call(request, 'POST', `/api/applications/${app._id}/decision`, { role: 'manager', body: { outcome: 'approved', notes: 'Approve anyway.' } });
    expect(noReason.status).toBe(400);
    expect(noReason.data.error).toMatch(/overrideReason/);
    const shortReason = await call(request, 'POST', `/api/applications/${app._id}/decision`, { role: 'manager', body: { outcome: 'approved', notes: 'Approve anyway.', overrideReason: 'trust me' } });
    expect(shortReason.status).toBe(400);
    const ok = await call(request, 'POST', `/api/applications/${app._id}/decision`, {
      role: 'manager',
      body: { outcome: 'approved', notes: 'Approve with override.', overrideReason: 'Field visit confirmed the shop stock and cash flow.' },
    });
    expect(ok.status).toBe(201);
    expect(ok.data.approval.action).toBe('decline_override');
    expect(ok.data.approval.tierRequired).toBe('manager');
    test.info().annotations.push({ type: 'approvalId', description: ok.data.approval._id });
  });

  test('officer checking a manager-tier / >100,000 proposal → 403 INSUFFICIENT_AUTHORITY', async ({ request }) => {
    const { data } = await call(request, 'GET', '/api/approvals?status=pending', { role: 'admin' });
    const fin1007 = await appByRef(request, 'FIN-1007');
    const approval = data.approvals.find((a) => a.applicationId === fin1007._id);
    expect(approval).toBeTruthy();
    expect(approval.amount).toBeGreaterThan(100000);
    const r = await call(request, 'POST', `/api/approvals/${approval._id}/approve`, { role: 'officer', body: { note: 'Officer tries to approve.' } });
    expect(r.status).toBe(403);
    expect(r.data.code).toBe('INSUFFICIENT_AUTHORITY');
    // decline_override approve needs a checker note
    const noNote = await call(request, 'POST', `/api/approvals/${approval._id}/approve`, { role: 'admin', body: {} });
    expect(noNote.status).toBe(400);
    expect(noNote.data.code).toBe('NOTE_REQUIRED');
    // clean up: admin rejects with a proper note
    const rej = await call(request, 'POST', `/api/approvals/${approval._id}/reject`, { role: 'admin', body: { note: 'Send back: needs a fresh field visit.' } });
    expect(rej.status).toBe(200);
    expect(rej.data.approval.status).toBe('rejected');
  });

  test('borrower cannot list or act on approvals', async ({ request }) => {
    const { data } = await call(request, 'GET', '/api/approvals', { role: 'admin' });
    const any = data.approvals[0];
    expect((await call(request, 'POST', `/api/approvals/${any._id}/approve`, { role: 'borrower', body: { note: 'borrower approves' } })).status).toBe(403);
  });

  test('new application without documents cannot be proposed for approval', async ({ request }) => {
    const created = await submit(request, { purpose: 'Doc-gated proposal check.' });
    const r = await call(request, 'POST', `/api/applications/${created.data.application._id}/decision`, { role: 'officer', body: { outcome: 'approved', notes: 'Try without documents.' } });
    // Either documents block it, or (if model said Decline) override reason is demanded — both are 400.
    expect(r.status).toBe(400);
  });
});

test.describe('documents', () => {
  let appId;
  test.beforeAll(async ({ request }) => {
    const r = await submit(request, { purpose: 'Document upload checks.' });
    appId = r.data.application._id;
  });

  test('non-PDF/JPG/PNG bytes renamed .pdf → 400', async ({ request }) => {
    const r = await call(request, 'POST', `/api/applications/${appId}/documents`, {
      role: 'borrower',
      multipart: { type: 'cnic_front', file: { name: 'cnic.pdf', mimeType: 'application/pdf', buffer: Buffer.from('MZ this is really an exe, not a pdf') } },
    });
    expect(r.status).toBe(400);
    expect(r.data.error).toMatch(/PDF, JPG, or PNG/);
  });

  test('> 5 MB → 413 (or 400)', async ({ request }) => {
    const big = Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024 + 10, 0x20)]);
    const r = await call(request, 'POST', `/api/applications/${appId}/documents`, {
      role: 'borrower',
      multipart: { type: 'cnic_front', file: { name: 'big.pdf', mimeType: 'application/pdf', buffer: big } },
    });
    expect([400, 413]).toContain(r.status);
  });

  test('unknown type / missing file → 400', async ({ request }) => {
    expect((await call(request, 'POST', `/api/applications/${appId}/documents`, {
      role: 'borrower', multipart: { type: 'selfie', file: { name: 'a.pdf', mimeType: 'application/pdf', buffer: PDF } },
    })).status).toBe(400);
    expect((await call(request, 'POST', `/api/applications/${appId}/documents`, { role: 'borrower', multipart: { type: 'cnic_front' } })).status).toBe(400);
  });

  test('borrower sees only generic status; staff sees full record', async ({ request }) => {
    const up = await call(request, 'POST', `/api/applications/${appId}/documents`, {
      role: 'borrower',
      multipart: { type: 'cnic_front', file: { name: 'cnic.pdf', mimeType: 'application/pdf', buffer: PDF } },
    });
    expect(up.status).toBe(201);
    expect(Object.keys(up.data.document).sort()).toEqual(['id', 'message', 'status', 'type']);
    const list = await call(request, 'GET', `/api/applications/${appId}/documents`, { role: 'borrower' });
    for (const doc of list.data.documents) expect(Object.keys(doc).sort()).toEqual(['id', 'message', 'status', 'type']);
    const staffList = await call(request, 'GET', `/api/applications/${appId}/documents`, { role: 'officer' });
    expect(Object.keys(staffList.data.documents[0]).length).toBeGreaterThan(4);
    expect((await call(request, 'GET', `/api/documents/${up.data.document.id}`, { role: 'borrower' })).status).toBe(403);
  });

  test('borrower cannot upload to someone else\'s application', async ({ request }) => {
    const other = await appByRef(request, 'FIN-1006');
    const r = await call(request, 'POST', `/api/applications/${other._id}/documents`, {
      role: 'borrower', multipart: { type: 'cnic_front', file: { name: 'a.pdf', mimeType: 'application/pdf', buffer: PDF } },
    });
    expect([403, 404]).toContain(r.status);
  });
});

test.describe('audit', () => {
  test('verify intact → tamper → tampered → restore → intact', async ({ request }) => {
    const created = await submit(request, { purpose: 'Audit tamper round-trip.' });
    const detail = await appDetail(request, created.data.application._id);
    const event = detail.audits.find((e) => e.eventType === 'application_submitted');
    expect(event).toBeTruthy();
    const v1 = await call(request, 'POST', `/api/audit/${event._id}/verify`, { role: 'officer' });
    expect(v1.data.result.status).toBe('intact');
    const t = await call(request, 'POST', `/api/audit/${event._id}/demo-tamper`, { role: 'officer' });
    expect(t.data.result.status).toBe('tampered');
    expect((await call(request, 'POST', `/api/audit/${event._id}/verify`, { role: 'officer' })).data.result.status).toBe('tampered');
    const r = await call(request, 'POST', `/api/audit/${event._id}/demo-restore`, { role: 'officer' });
    expect(r.data.result.status).toBe('intact');
    // borrower can verify own event but not tamper
    expect((await call(request, 'POST', `/api/audit/${event._id}/verify`, { role: 'borrower' })).status).toBe(200);
    expect((await call(request, 'POST', `/api/audit/${event._id}/demo-tamper`, { role: 'borrower' })).status).toBe(403);
  });

  test('tamper on a non-submitted event is blocked', async ({ request }) => {
    const fin1002 = await appByRef(request, 'FIN-1002');
    const detail = await appDetail(request, fin1002._id);
    const event = detail.audits.find((e) => e.eventType !== 'application_submitted');
    expect(event).toBeTruthy();
    const r = await call(request, 'POST', `/api/audit/${event._id}/demo-tamper`, { role: 'officer' });
    expect(r.status).toBe(400);
  });

  test('borrower cannot verify another borrower\'s audit event', async ({ request }) => {
    const fin1006 = await appByRef(request, 'FIN-1006');
    const detail = await appDetail(request, fin1006._id);
    const r = await call(request, 'POST', `/api/audit/${detail.audits[0]._id}/verify`, { role: 'borrower' });
    expect(r.status).toBe(403);
  });

  test('bad audit id → 400/404, not 500', async ({ request }) => {
    expect([400, 404]).toContain((await call(request, 'POST', '/api/audit/not-an-id/verify', { role: 'officer' })).status);
    expect((await call(request, 'POST', '/api/audit/000000000000000000000000/verify', { role: 'officer' })).status).toBe(404);
  });
});

test.describe('public verify', () => {
  test('q < 4 chars → 400', async ({ request }) => {
    expect((await call(request, 'GET', '/api/public/verify?q=ab')).status).toBe(400);
    expect((await call(request, 'GET', '/api/public/verify')).status).toBe(400);
    expect((await call(request, 'GET', '/api/public/verify?q=%20%20%20abc%20')).status).toBe(400);
  });

  test('unknown ref → no match message', async ({ request }) => {
    const r = await call(request, 'GET', '/api/public/verify?q=FIN-99999');
    expect(r.status).toBe(404);
    expect(r.data.error).toMatch(/No anchored event matches/);
  });

  test('lowercase ref works; response has no names/CNIC/phone/amounts', async ({ request }) => {
    const r = await call(request, 'GET', '/api/public/verify?q=fin-1002');
    expect(r.status).toBe(200);
    expect(r.data.events.length).toBeGreaterThan(0);
    // hashes/ids are hex and can contain digit runs — strip them before PII checks
    const text = JSON.stringify(r.data, (k, v) => (['hash', 'recomputedHash', 'id'].includes(k) ? '' : v));
    expect(text).not.toMatch(/Ayesha|Khan|borrower@finova/i);
    expect(text).not.toMatch(/\d{5}-?\d{7}-?\d/); // CNIC
    expect(text).not.toMatch(/03\d{2}-?\d{7}/); // phone
    expect(text).not.toMatch(/80000|80,000|loanAmount|monthlyIncome|principal/); // FIN-1002 amount
    const allowed = ['id', 'eventType', 'reference', 'mode', 'hash', 'recomputedHash', 'status', 'summary', 'explorerUrl', 'chainChecked'];
    for (const ev of r.data.events) for (const key of Object.keys(ev)) expect(allowed).toContain(key);
  });

  test('regex metacharacters in q do not error', async ({ request }) => {
    const r = await call(request, 'GET', `/api/public/verify?q=${encodeURIComponent('.*(+[')}`);
    expect([400, 404]).toContain(r.status);
  });
});
