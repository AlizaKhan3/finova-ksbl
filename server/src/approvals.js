import { Application, Approval, Loan, SecurityEvent, User } from './models.js';
import { canonical, recordAudit, sha256 } from './audit.js';
import { decideApplication, disburseLoan } from './workflow.js';
import { httpError } from './http.js';

export const STAFF = ['loan_officer', 'manager', 'admin'];

export function isStaff(user) {
  return STAFF.includes(user?.role);
}

export function flags() {
  const on = (name) => ['1', 'true', 'yes'].includes(String(process.env[name] || '').toLowerCase());
  return {
    makerChecker: on('MAKER_CHECKER_ENABLED'),
    docVerification: on('DOC_VERIFICATION_ENABLED'),
  };
}

function tierCap() {
  return Number(process.env.MC_TIER1_MAX || 100000);
}

function defaultRate() {
  return Number(process.env.DEFAULT_ANNUAL_RATE || 24);
}

export function chooseAction(app, body) {
  if (body.outcome === 'rejected') return 'application_reject';
  const modelRec = app.ai?.modelRecommendation || app.ai?.recommendation;
  const desk = app.ai?.recommendation;
  if (modelRec === 'Decline' || desk === 'Decline' || desk === 'Further verification required') return 'decline_override';
  const rate = Number(body.annualInterestRate ?? defaultRate());
  if (Number.isFinite(rate) && Math.abs(rate - defaultRate()) > 0.001) return 'rate_deviation';
  return 'application_approve';
}

export function tierFor(action, amount) {
  if (['decline_override', 'fraud_confirm', 'rate_deviation'].includes(action)) return 'manager';
  return Number(amount) > tierCap() ? 'manager' : 'officer';
}

function snapshot(app) {
  return {
    applicationId: String(app.id),
    reference: app.reference,
    status: app.status,
    loanAmount: app.loanAmount,
    tenureMonths: app.tenureMonths,
    version: app.version || 1,
    score: app.ai?.score ?? null,
    recommendation: app.ai?.recommendation || '',
    docStatus: app.docStatus || 'none',
  };
}

export function approvalProposedPayload(approval) {
  return {
    event: 'approval_proposed',
    approvalId: String(approval.id || approval._id),
    applicationId: approval.applicationId || '',
    action: approval.action,
    amount: approval.amount ?? null,
    tierRequired: approval.tierRequired,
    makerId: String(approval.makerId),
    proposalHash: approval.proposalHash,
    makerNote: approval.makerNote || '',
  };
}

export function approvalDecidedPayload(approval, event) {
  return {
    event,
    approvalId: String(approval.id || approval._id),
    applicationId: approval.applicationId || '',
    action: approval.action,
    checkerId: approval.checkerId ? String(approval.checkerId) : '',
    checkerNote: approval.checkerNote || '',
    proposalHash: approval.proposalHash,
    makerNote: approval.makerNote || '',
  };
}

async function deny(user, code, entityId, status = 403) {
  await SecurityEvent.create({
    actorId: user?.id ? String(user.id) : '',
    action: 'approval_check',
    code,
    entityId: String(entityId || ''),
    at: new Date(),
  });
  throw httpError(status, code, code);
}

async function loadActor(user) {
  const actor = await User.findById(user.id);
  if (!actor || actor.active === false) await deny(user, 'USER_DISABLED', user.id);
  return actor;
}

function roleCanCheck(role, tier) {
  if (tier === 'manager') return role === 'manager' || role === 'admin';
  return STAFF.includes(role);
}

export async function assertChecker(user, approval) {
  const actor = await loadActor(user);
  if (String(actor.id) === String(approval.makerId)) await deny(user, 'SELF_APPROVAL_FORBIDDEN', approval.id, 409);
  const prior = await Approval.findOne({
    applicationId: approval.applicationId,
    makerId: actor.id,
    _id: { $ne: approval._id },
  });
  if (prior) await deny(user, 'CONFLICT_PRIOR_INVOLVEMENT', approval.id);
  if (!roleCanCheck(actor.role, approval.tierRequired)) await deny(user, 'INSUFFICIENT_AUTHORITY', approval.id);
  if (approval.applicationId) {
    const app = await Application.findById(approval.applicationId);
    if (app) {
      const borrower = await User.findById(app.borrower);
      if (borrower && String(borrower.id) === String(actor.id)) await deny(user, 'CONFLICT_OF_INTEREST', approval.id);
      if (borrower?.phone && actor.phone && borrower.phone === actor.phone) await deny(user, 'CONFLICT_OF_INTEREST', approval.id);
    }
  }
  return actor;
}

async function ageQueue() {
  const now = Date.now();
  const sla = Number(process.env.MC_SLA_HOURS || 24) * 3600000;
  const expiry = Number(process.env.MC_EXPIRY_HOURS || 72) * 3600000;
  const rows = await Approval.find({ status: { $in: ['pending', 'escalated'] } }).limit(300);
  for (const row of rows) {
    const age = now - new Date(row.proposedAt || row.createdAt).getTime();
    if (age > expiry) row.status = 'expired';
    else if (age > sla && row.status === 'pending') row.status = 'escalated';
    if (row.isModified()) await row.save();
  }
}

export async function proposeDecision(app, maker, body) {
  const action = chooseAction(app, body);
  const recommendation = app.ai?.recommendation;
  if (action === 'application_reject' && recommendation !== 'Approve') return null;
  if (flags().docVerification && action !== 'application_reject') {
    const { documentsBlockApproval } = await import('./documents.js');
    const block = await documentsBlockApproval(app);
    if (block) throw httpError(400, block, 'DOCUMENTS_INCOMPLETE');
  }
  const pending = await Approval.findOne({ entityId: String(app.id), action, status: 'pending' });
  if (pending) throw httpError(409, 'PROPOSAL_ALREADY_PENDING', 'PROPOSAL_ALREADY_PENDING');
  const payload = {
    outcome: body.outcome,
    notes: String(body.notes || '').trim(),
    overrideReason: String(body.overrideReason || '').trim(),
    annualInterestRate: body.annualInterestRate,
    disburseNow: Boolean(body.disburseNow),
  };
  if (action === 'decline_override' && payload.overrideReason.length < 12) {
    throw httpError(400, 'overrideReason is required (at least 12 characters) when approving a Decline or Further verification required recommendation.');
  }
  const proposalHash = sha256(canonical(payload));
  app.status = 'pending_approval';
  const targetHash = sha256(canonical(snapshot(app)));
  const amount = app.loanAmount;
  const approval = await Approval.create({
    action,
    entityType: 'application',
    entityId: String(app.id),
    applicationId: String(app.id),
    proposedPayload: payload,
    proposalHash,
    targetHash,
    amount,
    // Paying out the money is a manager decision, whatever the amount (same rule as POST /loans/:id/disburse).
    tierRequired: payload.disburseNow ? 'manager' : tierFor(action, amount),
    makerId: maker.id,
    makerNote: payload.notes,
    proposedAt: new Date(),
    status: 'pending',
    cycle: (await Approval.countDocuments({ applicationId: String(app.id), action })) + 1,
    aiSnapshot: { score: app.ai?.score, recommendation: app.ai?.recommendation, riskBand: app.ai?.riskBand },
    docSnapshot: { docStatus: app.docStatus || 'none' },
  });
  await app.save();
  await recordAudit({
    eventType: 'approval_proposed',
    entityType: 'approval',
    entityId: approval.id,
    applicationId: app.id,
    payload: approvalProposedPayload(approval),
    actorId: maker.id,
  });
  return approval;
}

export async function proposeDisburse(loan, maker, note = '') {
  const pending = await Approval.findOne({ entityId: String(loan.id), action: 'loan_disburse', status: 'pending' });
  if (pending) throw httpError(409, 'PROPOSAL_ALREADY_PENDING', 'PROPOSAL_ALREADY_PENDING');
  const payload = { loanId: String(loan.id) };
  const approval = await Approval.create({
    action: 'loan_disburse',
    entityType: 'loan',
    entityId: String(loan.id),
    applicationId: loan.application ? String(loan.application) : '',
    proposedPayload: payload,
    proposalHash: sha256(canonical(payload)),
    targetHash: sha256(canonical({ loanId: String(loan.id), status: loan.status, principal: loan.principal })),
    amount: loan.principal,
    tierRequired: 'manager',
    makerId: maker.id,
    makerNote: String(note || '').trim(),
    proposedAt: new Date(),
    status: 'pending',
    cycle: 1,
  });
  await recordAudit({
    eventType: 'approval_proposed',
    entityType: 'approval',
    entityId: approval.id,
    applicationId: approval.applicationId,
    payload: approvalProposedPayload(approval),
    actorId: maker.id,
  });
  return approval;
}

async function execute(approval, maker) {
  if (approval.action === 'loan_disburse') {
    const loan = await Loan.findById(approval.entityId);
    if (!loan) throw new Error('Loan not found');
    if (loan.status === 'approved') await disburseLoan(loan, maker, {});
    return { loan };
  }
  const app = await Application.findById(approval.entityId);
  if (!app) throw new Error('Application not found');
  if (['approved', 'rejected', 'disbursed'].includes(app.status)) return { application: app };
  const result = await decideApplication(app, maker, approval.proposedPayload || {});
  return result;
}

export async function approveProposal(approval, user, note = '') {
  await ageQueue();
  const fresh = await Approval.findById(approval.id);
  if (!fresh || !['pending', 'escalated'].includes(fresh.status)) {
    throw httpError(409, 'ALREADY_RESOLVED', 'ALREADY_RESOLVED');
  }
  await assertChecker(user, fresh);
  const needsNote = ['decline_override', 'rate_deviation'].includes(fresh.action);
  if (needsNote && String(note || '').trim().length < 8) throw httpError(400, 'NOTE_REQUIRED', 'NOTE_REQUIRED');
  if (fresh.applicationId && fresh.action !== 'loan_disburse') {
    const app = await Application.findById(fresh.applicationId);
    if (app && sha256(canonical(snapshot(app))) !== fresh.targetHash) {
      fresh.status = 'stale';
      await fresh.save();
      throw httpError(409, 'STALE_PROPOSAL', 'STALE_PROPOSAL');
    }
  }
  const claimed = await Approval.findOneAndUpdate(
    { _id: fresh._id, status: { $in: ['pending', 'escalated'] } },
    { $set: { status: 'approving', checkerId: user.id, checkerNote: String(note || '').trim(), checkedAt: new Date() } },
    { new: true },
  );
  if (!claimed) throw httpError(409, 'ALREADY_RESOLVED', 'ALREADY_RESOLVED');
  const maker = await User.findById(claimed.makerId);
  if (!maker || maker.active === false) {
    // The maker left or was disabled after proposing: never execute on their behalf (spec R12).
    claimed.status = 'escalated';
    claimed.checkerNote = `${claimed.checkerNote} Maker is no longer active; re-propose.`.trim();
    await claimed.save();
    throw httpError(409, 'The officer who proposed this is no longer active. Ask an active officer to propose it again.', 'MAKER_UNAVAILABLE');
  }
  try {
    const result = await execute(claimed, { id: maker.id, name: maker.name, role: maker.role });
    claimed.status = 'executed';
    await claimed.save();
    await recordAudit({
      eventType: 'approval_approved',
      entityType: 'approval',
      entityId: claimed.id,
      applicationId: claimed.applicationId,
      payload: approvalDecidedPayload(claimed, 'approval_approved'),
      actorId: user.id,
    });
    return { approval: claimed, ...result };
  } catch (error) {
    claimed.status = 'execution_failed';
    claimed.checkerNote = `${claimed.checkerNote} ${error.message}`.trim();
    await claimed.save();
    throw error;
  }
}

export async function rejectProposal(approval, user, note) {
  const clean = String(note || '').trim();
  if (clean.length < 8) throw httpError(400, 'NOTE_REQUIRED', 'NOTE_REQUIRED');
  await assertChecker(user, approval);
  if (!['pending', 'escalated'].includes(approval.status)) throw httpError(409, 'ALREADY_RESOLVED', 'ALREADY_RESOLVED');
  approval.status = approval.cycle >= 3 ? 'escalated' : 'rejected';
  approval.checkerId = user.id;
  approval.checkerNote = clean;
  approval.checkedAt = new Date();
  await approval.save();
  if (approval.applicationId && approval.status === 'rejected') {
    await Application.updateOne({ _id: approval.applicationId, status: 'pending_approval' }, { $set: { status: 'under_review' } });
  }
  await recordAudit({
    eventType: 'approval_rejected',
    entityType: 'approval',
    entityId: approval.id,
    applicationId: approval.applicationId,
    payload: approvalDecidedPayload(approval, 'approval_rejected'),
    actorId: user.id,
  });
  return approval;
}

export async function cancelProposal(approval, user, note) {
  const clean = String(note || '').trim();
  if (clean.length < 8) throw httpError(400, 'NOTE_REQUIRED', 'NOTE_REQUIRED');
  if (String(approval.makerId) !== String(user.id) && user.role !== 'admin') {
    throw httpError(403, 'Only the maker can cancel this proposal.');
  }
  if (approval.status !== 'pending' && approval.status !== 'escalated') {
    throw httpError(409, 'ALREADY_RESOLVED', 'ALREADY_RESOLVED');
  }
  approval.status = 'cancelled';
  // makerNote is part of the anchored proposal hash, so the cancel reason goes in its own field.
  approval.checkerNote = clean;
  await approval.save();
  if (approval.applicationId) {
    await Application.updateOne({ _id: approval.applicationId, status: 'pending_approval' }, { $set: { status: 'submitted' } });
  }
  await recordAudit({
    eventType: 'approval_cancelled',
    entityType: 'approval',
    entityId: approval.id,
    applicationId: approval.applicationId,
    payload: approvalDecidedPayload(approval, 'approval_cancelled'),
    actorId: user.id,
  });
  return approval;
}

export async function retryProposal(approval) {
  if (approval.status !== 'execution_failed') throw httpError(400, 'Only a failed execution can be retried.');
  const maker = await User.findById(approval.makerId);
  try {
    const result = await execute(approval, { id: maker.id, name: maker.name, role: maker.role });
    approval.status = 'executed';
    await approval.save();
    return { approval, ...result };
  } catch (error) {
    approval.status = 'execution_failed';
    await approval.save();
    throw error;
  }
}

export async function listApprovals(user, query) {
  await ageQueue();
  const filter = {};
  if (query.status) filter.status = String(query.status);
  if (query.mine === '1') filter.makerId = user.id;
  let rows = await Approval.find(filter).sort({ proposedAt: -1 }).limit(200).populate('makerId', 'name role').populate('checkerId', 'name role');
  if (query.awaitingMe === '1') {
    rows = rows.filter((row) => ['pending', 'escalated'].includes(row.status)
      && String(row.makerId?._id || row.makerId) !== String(user.id)
      && roleCanCheck(user.role, row.tierRequired));
  }
  return rows;
}
