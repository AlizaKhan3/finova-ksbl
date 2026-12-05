import { Application, Loan } from './models.js';
import { BUSINESS_TYPES, TENURES } from './constants.js';
import { httpError } from './http.js';
import { asInt, idOf, round2 } from './money.js';
import { addMonths, buildSchedule, syncLoan } from './schedule.js';
import { assess } from './scoring.js';
import { creditView } from './creditView.js';
import {
  decisionPayload,
  disbursementPayload,
  evidencePayload,
  recordAudit,
  repaymentPayload,
  submittedPayload,
} from './audit.js';

function actorId(user) {
  return user.id || user._id;
}

export function cleanApplicationInput(body) {
  if (body.pastRepaymentScore == null || body.pastRepaymentScore === '') body = { ...body, pastRepaymentScore: 50 };
  const businessType = String(body.businessType || '').toLowerCase();
  if (!BUSINESS_TYPES.includes(businessType)) throw httpError(400, 'Choose a business type.');
  const tenureMonths = asInt(body.tenureMonths);
  if (!TENURES.includes(tenureMonths)) {
    throw httpError(400, `Tenure must be one of ${TENURES.join(', ')} months.`);
  }
  const purpose = String(body.purpose || '').trim();
  if (purpose.length < 8 || purpose.length > 400) {
    throw httpError(400, 'Describe the purpose of the loan in a sentence.');
  }
  const city = String(body.city || '').trim();
  if (city.length < 2) throw httpError(400, 'City is required.');
  const phone = String(body.phone || '').trim();
  if (phone.length < 7 || phone.length > 20) throw httpError(400, 'Enter a phone number.');
  const cnic = String(body.cnic || '').trim();
  if (cnic && !/^\d{5}-?\d{7}-?\d$/.test(cnic)) {
    throw httpError(400, 'CNIC should look like 42101-1234567-1, or leave it blank.');
  }
  const number = (key, min, max) => {
    const raw = body[key];
    // Blank, null, booleans and arrays must not silently become 0.
    if (raw == null || raw === '' || !['number', 'string'].includes(typeof raw) || (typeof raw === 'string' && !raw.trim())) {
      throw httpError(400, `${key} is required.`);
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || value < min || value > max) {
      throw httpError(400, `${key} must be between ${min} and ${max}.`);
    }
    return value;
  };
  return {
    phone,
    city,
    cnic,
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
    purpose,
    ...cashFlowFields(body, number),
    expansion: cleanExpansion(body.expansion),
    evidence: defaultEvidence(body.evidence),
  };
}

function cashFlowFields(body, number) {
  const monthlyIncome = round2(number('monthlyIncome', 1000, 5000000));
  const optional = (key, max) => {
    if (body[key] == null || body[key] === '') return undefined;
    return round2(number(key, 0, max));
  };
  const monthlyRevenue = optional('monthlyRevenue', 5000000) ?? monthlyIncome;
  const businessExpenses = optional('businessExpenses', 5000000);
  const householdExpenses = optional('householdExpenses', 5000000);
  const existingMonthlyInstallments = optional('existingMonthlyInstallments', 500000) ?? 0;
  const monthlyExpenses = businessExpenses != null && householdExpenses != null
    ? round2(businessExpenses + householdExpenses)
    : round2(number('monthlyExpenses', 0, 5000000));
  return {
    monthlyIncome: monthlyRevenue,
    monthlyRevenue,
    monthlyExpenses,
    businessExpenses,
    householdExpenses,
    existingMonthlyInstallments,
  };
}

function cleanExpansion(raw) {
  if (!raw || raw.enabled === false) return null;
  const num = (key) => {
    const value = Number(raw[key]);
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  };
  const expansion = {
    projectedMonthlyRevenue: num('projectedMonthlyRevenue'),
    rent: num('rent'),
    salaries: num('salaries'),
    utilities: num('utilities'),
    setupCost: num('setupCost'),
  };
  const any = Object.values(expansion).some((value) => value > 0);
  return any ? expansion : null;
}

export const EVIDENCE_FIELDS = [
  'monthlyRevenue',
  'businessExpenses',
  'householdExpenses',
  'existingMonthlyInstallments',
  'mobileWalletTransactions',
  'mobileWalletVolume',
  'utilityOnTimeRate',
  'existingDebt',
  'pastRepaymentScore',
  'businessAgeMonths',
];

export const EVIDENCE_SOURCES = [
  'self_declared',
  'bank_statement',
  'mobile_wallet',
  'pos_qr',
  'utility_bills',
  'supplier_invoices',
  'cnic_check',
];

export function defaultEvidence(overrides = {}) {
  const evidence = {};
  for (const field of EVIDENCE_FIELDS) {
    const row = overrides[field] || {};
    evidence[field] = {
      status: row.status === 'verified' ? 'verified' : 'self_declared',
      source: row.source || 'self_declared',
      note: row.note || '',
      verifiedAt: row.verifiedAt || null,
      officerId: row.officerId || null,
    };
  }
  return evidence;
}

export function evidenceMap(evidence = {}) {
  const map = {};
  for (const field of EVIDENCE_FIELDS) {
    map[field] = evidence[field]?.status === 'verified' ? 'verified' : 'self_declared';
  }
  return map;
}

export function aiPayload(record) {
  return {
    monthlyIncome: record.monthlyIncome,
    monthlyRevenue: record.monthlyRevenue ?? record.monthlyIncome,
    businessExpenses: record.businessExpenses,
    householdExpenses: record.householdExpenses,
    existingMonthlyInstallments: record.existingMonthlyInstallments || 0,
    incomeStability: record.incomeStability,
    monthlyExpenses: record.monthlyExpenses,
    mobileWalletTransactions: record.mobileWalletTransactions,
    mobileWalletVolume: record.mobileWalletVolume,
    utilityOnTimeRate: record.utilityOnTimeRate,
    existingDebt: record.existingDebt,
    pastRepaymentScore: record.pastRepaymentScore,
    dependents: record.dependents,
    businessAgeMonths: record.businessAgeMonths,
    loanAmount: record.loanAmount,
    tenureMonths: record.tenureMonths,
    businessType: record.businessType,
    annualInterestRate: record.decision?.annualInterestRate || 24,
    expansion: record.expansion || undefined,
    evidence: evidenceMap(record.evidence),
  };
}

function cleanCompany(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = (value, max) => String(value ?? '').trim().slice(0, max);
  const company = { registrationNumber: text(raw.registrationNumber, 40), legalName: text(raw.legalName, 160) };
  return company.registrationNumber || company.legalName ? company : null;
}

// Underwriting inputs can only change while the file is still being assessed (spec: decided files are frozen).
export const EDITABLE_STATUSES = ['submitted', 'under_review', 'returned_for_correction', 'on_hold'];
export function assertEditable(app, what = 'This file') {
  if (app.status === 'pending_approval') {
    throw httpError(409, `${what} cannot change while a decision is waiting for approval. Cancel the proposal first.`, 'FILE_LOCKED');
  }
  if (!EDITABLE_STATUSES.includes(app.status)) {
    throw httpError(409, `${what} cannot change after a decision.`, 'FILE_LOCKED');
  }
}

// Each verification is kept, so an earlier evidence event still verifies after the field is checked again.
export function pushEvidenceHistory(app, field, row) {
  const history = Array.isArray(app.evidenceHistory) ? [...app.evidenceHistory] : [];
  history.push({ field, ...row });
  app.evidenceHistory = history;
  app.markModified('evidenceHistory');
}

// References are FIN-<1001 + n>. Concurrent submits can pick the same n, so retry on the unique index.
async function createWithReference(fields, fixed) {
  if (fixed) return Application.create({ ...fields, reference: fixed });
  let next = 1001 + (await Application.countDocuments());
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      return await Application.create({ ...fields, reference: `FIN-${next}` });
    } catch (error) {
      if (error?.code !== 11000 || !error?.keyPattern?.reference) throw error;
      next += 1 + Math.floor(Math.random() * 3);
    }
  }
  throw httpError(409, 'Too many applications at once. Please submit again.');
}

export async function submitApplication(user, body, { submittedAt = new Date(), reference } = {}) {
  const input = cleanApplicationInput({
    ...body,
    phone: body.phone || user.phone,
    city: body.city || user.city,
  });
  const allowedGender = ['woman', 'man', 'unspecified'];
  const auditGender = allowedGender.includes(body.auditGender) ? body.auditGender : 'unspecified';
  const name = String(body.applicantName || user.name || '').trim();
  if (name.length < 2) throw httpError(400, 'Applicant name is required.');
  if (!body.consentAt) throw httpError(400, 'consentAt is required before scoring.');
  const consentAt = new Date(body.consentAt);
  if (Number.isNaN(consentAt.getTime())) throw httpError(400, 'consentAt must be a date.');
  // Only the seed passes a fixed reference; client-supplied docStatus/evidence are ignored otherwise.
  const trusted = Boolean(reference);
  if (!trusted) input.evidence = defaultEvidence({});
  const fields = {
    consentAt,
    applicantType: ['individual', 'sole_proprietor', 'registered_company'].includes(body.applicantType) ? body.applicantType : 'individual',
    company: cleanCompany(body.company),
    borrower: actorId(user),
    applicantName: name,
    auditGender,
    status: 'submitted',
    ...input,
    docStatus: (trusted && body.docStatus) || (['1', 'true', 'yes'].includes(String(process.env.DOC_VERIFICATION_ENABLED || '').toLowerCase()) ? 'incomplete' : 'none'),
  };
  const app = await createWithReference(fields, reference);
  await Application.collection.updateOne(
    { _id: app._id },
    { $set: { createdAt: submittedAt, updatedAt: submittedAt } },
  );
  const assessment = await assess(aiPayload(app));
  app.ai = {
    ...assessment,
    ...creditView(app, assessment.affordability),
    applicationScore: assessment.score,
    assessedAt: submittedAt,
  };
  app.createdAt = submittedAt;
  await app.save();
  await recordAudit({
    eventType: 'application_submitted',
    entityType: 'application',
    entityId: app.id,
    applicationId: app.id,
    payload: submittedPayload(app),
    actorId: actorId(user),
    createdAt: submittedAt,
  });
  return app;
}

export async function decideApplication(app, officer, options) {
  const { outcome, notes = '', disburseNow = false, decidedAt = new Date() } = options;
  if (!['submitted', 'pending_approval'].includes(app.status)) throw httpError(400, 'This application already has a decision.');
  if (!['approved', 'rejected'].includes(outcome)) throw httpError(400, 'Decision must be approved or rejected.');
  const cleanNotes = String(notes || '').trim();
  const overrideReason = String(options.overrideReason || '').trim();
  if (outcome === 'rejected' && cleanNotes.length < 8) {
    throw httpError(400, 'notes must explain the rejection.');
  }
  const modelRec = app.ai?.modelRecommendation || app.ai?.recommendation;
  const deskRec = app.ai?.recommendation;
  const needsOverride = outcome === 'approved' && (modelRec === 'Decline' || deskRec === 'Decline' || deskRec === 'Further verification required');
  if (needsOverride && overrideReason.length < 12) {
    throw httpError(400, 'overrideReason is required (at least 12 characters) when approving a Decline or Further verification required recommendation.');
  }
  const rate = Number(options.annualInterestRate ?? 24);
  if (outcome === 'approved' && (!Number.isFinite(rate) || rate < 0 || rate > 48)) {
    throw httpError(400, 'Annual interest rate must be between 0 and 48.');
  }
  app.decision = {
    outcome,
    notes: cleanNotes,
    overrideReason: needsOverride ? overrideReason : '',
    annualInterestRate: outcome === 'approved' ? rate : null,
    officer: actorId(officer),
    decidedAt,
  };
  app.status = outcome === 'approved' ? 'approved' : 'rejected';
  await app.save();
  await recordAudit({
    eventType: outcome === 'approved' ? 'application_approved' : 'application_rejected',
    entityType: 'application',
    entityId: app.id,
    applicationId: app.id,
    payload: decisionPayload(app),
    actorId: actorId(officer),
    createdAt: decidedAt,
  });
  if (outcome !== 'approved') return { application: app, loan: null };

  const schedule = buildSchedule({
    principal: app.loanAmount,
    annualRate: rate,
    tenureMonths: app.tenureMonths,
    startDate: decidedAt,
  });
  const loan = await Loan.create({
    application: app._id,
    borrower: app.borrower._id || app.borrower,
    officer: actorId(officer),
    reference: app.reference,
    principal: app.loanAmount,
    tenureMonths: app.tenureMonths,
    annualInterestRate: rate,
    emi: schedule.emi,
    outstanding: app.loanAmount,
    totalPaid: 0,
    status: 'approved',
    approvedAt: decidedAt,
    installments: schedule.installments,
    payments: [],
  });
  app.loan = loan._id;
  await app.save();
  if (disburseNow) await disburseLoan(loan, officer, { disbursedAt: decidedAt, application: app });
  return { application: app, loan };
}

export async function verifyEvidence(app, officer, { field, source, note }) {
  assertEditable(app, 'Evidence on this file');
  if (!EVIDENCE_FIELDS.includes(field)) throw httpError(400, 'That figure cannot be verified here.');
  if (!EVIDENCE_SOURCES.includes(source) || source === 'self_declared') {
    throw httpError(400, 'Choose how the evidence was checked.');
  }
  const verifiedAt = new Date();
  const evidence = defaultEvidence(app.evidence || {});
  evidence[field] = {
    status: 'verified',
    source,
    note: String(note || '').trim(),
    verifiedAt,
    officerId: String(actorId(officer)),
  };
  app.evidence = evidence;
  app.markModified('evidence');
  pushEvidenceHistory(app, field, evidence[field]);
  await app.save();
  await recordAudit({
    eventType: 'evidence_verified',
    entityType: 'application',
    entityId: app.id,
    applicationId: app.id,
    payload: evidencePayload(app, field),
    actorId: actorId(officer),
    createdAt: verifiedAt,
  });
  const assessment = await assess(aiPayload(app));
  app.ai = {
    ...assessment,
    applicationScore: app.ai?.applicationScore ?? app.ai?.score ?? assessment.score,
    assessedAt: new Date(),
  };
  await app.save();
  return app;
}

export async function disburseLoan(loan, officer, { disbursedAt = new Date(), application } = {}) {
  if (loan.status !== 'approved') {
    throw httpError(400, 'Only an approved loan that has not been disbursed can be disbursed.');
  }
  loan.disbursedAt = disbursedAt;
  loan.status = 'active';
  loan.installments.forEach((installment, index) => {
    installment.dueDate = addMonths(disbursedAt, index + 1);
  });
  syncLoan(loan);
  await loan.save();
  const app = application || await Application.findById(loan.application);
  if (app) {
    app.status = 'disbursed';
    app.loan = loan._id;
    await app.save();
  }
  await recordAudit({
    eventType: 'loan_disbursed',
    entityType: 'loan',
    entityId: loan.id,
    applicationId: idOf(loan.application),
    loanId: loan.id,
    payload: disbursementPayload(loan),
    actorId: actorId(officer),
    createdAt: disbursedAt,
  });
  return loan;
}

export async function recordPayment(loan, body, actor) {
  if (loan.status === 'approved') throw httpError(400, 'Disburse the loan before recording a payment.');
  if (loan.status === 'closed') throw httpError(400, 'This loan is already closed.');
  const installment = loan.installments.id(body.installmentId)
    || loan.installments.find((row) => String(row.number) === String(body.installmentId));
  if (!installment) throw httpError(404, 'Installment not found.');
  if (installment.status === 'on_time' || installment.status === 'late') {
    throw httpError(400, 'That installment is already paid.');
  }
  const remaining = round2(installment.amountDue - (installment.amountPaid || 0));
  const pay = body.amount == null || body.amount === '' ? remaining : round2(body.amount);
  if (pay <= 0) throw httpError(400, 'Amount must be greater than zero.');
  if (pay - remaining > 0.5) throw httpError(400, `Amount is above the remaining PKR ${remaining}.`);
  const when = body.paidAt ? new Date(body.paidAt) : new Date();
  if (Number.isNaN(when.getTime())) throw httpError(400, 'Payment date is invalid.');
  const fully = pay + 0.49 >= remaining;
  const grace = new Date(installment.dueDate);
  grace.setDate(grace.getDate() + 3);
  const recordedStatus = !fully ? 'partial' : (when <= grace ? 'on_time' : 'late');
  installment.amountPaid = round2((installment.amountPaid || 0) + pay);
  installment.paidAt = when;
  installment.status = recordedStatus;
  const payment = {
    installmentNumber: installment.number,
    amount: pay,
    paidAt: when,
    recordedStatus,
  };
  loan.payments.push(payment);
  syncLoan(loan);
  await loan.save();
  const saved = loan.payments[loan.payments.length - 1];
  await recordAudit({
    eventType: 'repayment_recorded',
    entityType: 'loan',
    entityId: loan.id,
    applicationId: idOf(loan.application),
    loanId: loan.id,
    payload: repaymentPayload(loan, saved),
    actorId: actorId(actor),
    createdAt: when,
  });
  return loan;
}

export async function refreshActiveLoans() {
  const loans = await Loan.find({ status: 'active' });
  for (const loan of loans) {
    const before = loan.installments.map((row) => row.status).join(',');
    syncLoan(loan);
    const after = loan.installments.map((row) => row.status).join(',');
    if (before !== after) await loan.save();
  }
}
