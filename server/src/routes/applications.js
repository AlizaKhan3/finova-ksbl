import { Router } from 'express';
import { Application, AuditEvent, Loan } from '../models.js';
import { requireAuth, requireRole } from '../auth.js';
import { httpError, wrap } from '../http.js';
import { idOf } from '../money.js';
import { decideApplication, submitApplication, verifyEvidence, EVIDENCE_SOURCES } from '../workflow.js';
import { linkWallet } from '../wallet.js';
import { flags, isStaff, proposeDecision } from '../approvals.js';
import { creditView } from '../creditView.js';
import { assess } from '../scoring.js';
import { BUSINESS_TYPES, TENURES } from '../constants.js';

const router = Router();
router.use(requireAuth);

function staff(user) {
  return isStaff(user);
}

function canSee(user, app) {
  return staff(user) || idOf(app.borrower) === user.id;
}

const populate = (query) => query
  .populate('borrower', 'name email city phone')
  .populate('decision.officer', 'name email');

router.get('/meta', wrap(async (_req, res) => {
  res.json({ businessTypes: BUSINESS_TYPES, tenures: TENURES, defaultAnnualRate: 24 });
}));

router.get('/', wrap(async (req, res) => {
  const filter = {};
  if (!staff(req.user)) filter.borrower = req.user.id;
  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.q) {
    const q = String(req.query.q).trim().slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { reference: new RegExp(q, 'i') },
      { applicantName: new RegExp(q, 'i') },
      { city: new RegExp(q, 'i') },
      { businessType: new RegExp(q, 'i') },
    ];
  }
  const sort = req.query.sort === 'oldest' ? { createdAt: 1 } : { createdAt: -1 };
  const applications = await populate(Application.find(filter).sort(sort).limit(200));
  res.json({ applications });
}));

router.post('/', requireRole('borrower'), wrap(async (req, res) => {
  const app = await submitApplication({ ...req.user, name: req.user.name, phone: req.body.phone, city: req.body.city }, req.body);
  const full = await populate(Application.findById(app.id));
  res.status(201).json({ application: full });
}));

router.get('/:id', wrap(async (req, res) => {
  const application = await populate(Application.findById(req.params.id));
  if (!application) throw httpError(404, 'Application not found.');
  if (!canSee(req.user, application)) throw httpError(404, 'Application not found.');
  const loan = application.loan ? await Loan.findById(application.loan) : null;
  const audits = await AuditEvent.find({ applicationId: application.id }).sort({ createdAt: 1 }).populate('actor', 'name role');
  res.json({ application, loan, audits });
}));

router.post('/:id/wallet-link', wrap(async (req, res) => {
  const app = await Application.findById(req.params.id);
  if (!app) throw httpError(404, 'Application not found.');
  if (!canSee(req.user, app)) throw httpError(403, 'You cannot link a wallet on this file.');
  await linkWallet(app, req.user, {
    provider: req.body?.provider,
    walletNumber: req.body?.walletNumber,
  });
  const application = await populate(Application.findById(app.id));
  const audits = await AuditEvent.find({ applicationId: application.id }).sort({ createdAt: 1 }).populate('actor', 'name role');
  res.status(201).json({ application, audits, label: 'Simulated wallet link (demo)' });
}));

router.post('/:id/rescore', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const app = await Application.findById(req.params.id);
  if (!app) throw httpError(404, 'Application not found.');
  if (app.status !== 'submitted') throw httpError(400, 'Only a waiting application can be rescored.');
  const assessment = await assess(app.toObject());
  app.ai = {
    ...assessment,
    ...creditView(app, assessment.affordability),
    applicationScore: app.ai?.applicationScore ?? app.ai?.score ?? assessment.score,
    assessedAt: new Date(),
  };
  await app.save();
  const application = await populate(Application.findById(app.id));
  res.json({ application });
}));

router.get('/meta/evidence-sources', wrap(async (_req, res) => {
  res.json({ sources: EVIDENCE_SOURCES.filter((source) => source !== 'self_declared') });
}));

router.post('/:id/evidence', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const app = await Application.findById(req.params.id);
  if (!app) throw httpError(404, 'Application not found.');
  await verifyEvidence(app, req.user, req.body || {});
  const application = await populate(Application.findById(app.id));
  const audits = await AuditEvent.find({ applicationId: application.id }).sort({ createdAt: 1 }).populate('actor', 'name role');
  res.json({ application, audits });
}));

router.post('/:id/decision', requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const app = await Application.findById(req.params.id);
  if (!app) throw httpError(404, 'Application not found.');
  const body = {
    outcome: req.body.outcome,
    notes: req.body.notes,
    overrideReason: req.body.overrideReason,
    annualInterestRate: req.body.annualInterestRate,
    disburseNow: Boolean(req.body.disburseNow),
  };
  if (flags().makerChecker) {
    const approval = await proposeDecision(app, req.user, body);
    if (approval) {
      const application = await populate(Application.findById(app.id));
      res.status(201).json({ application, approval, loan: null });
      return;
    }
  }
  await decideApplication(app, req.user, body);
  const application = await populate(Application.findById(app.id));
  const loan = application.loan ? await Loan.findById(application.loan) : null;
  const audits = await AuditEvent.find({ applicationId: application.id }).sort({ createdAt: 1 }).populate('actor', 'name role');
  res.json({ application, loan, audits });
}));

export default router;
