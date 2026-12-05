import { Router } from 'express';
import { Application } from '../models.js';
import { requireAuth, requireRole } from '../auth.js';
import { wrap } from '../http.js';
import { getFairnessReport } from '../scoring.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

router.get('/', wrap(async (_req, res) => {
  const [model, applications] = await Promise.all([
    getFairnessReport(),
    Application.find().select('reference applicantName auditGender status ai.score ai.riskBand'),
  ]);
  const groups = ['woman', 'man', 'unspecified'].map((gender) => {
    const rows = applications.filter((app) => (app.auditGender || 'unspecified') === gender);
    const decided = rows.filter((app) => app.status !== 'submitted');
    const approved = decided.filter((app) => app.status === 'approved' || app.status === 'disbursed');
    const scores = rows.map((app) => app.ai?.score).filter((score) => Number.isFinite(score));
    return {
      gender,
      count: rows.length,
      decided: decided.length,
      approved: approved.length,
      approvalRate: decided.length ? round3(approved.length / decided.length) : null,
      averageScore: scores.length ? round1(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null,
    };
  });
  const comparable = groups.filter((group) => group.gender !== 'unspecified' && group.approvalRate != null);
  const scoreGroups = groups.filter((group) => group.gender !== 'unspecified' && group.averageScore != null);
  res.json({
    officerDecides: 'A human loan officer makes the final decision. The score is decision support.',
    storedOnlyForAudit: 'auditGender is saved on the application for this report. It is not sent to the scoring model.',
    model,
    book: {
      groups,
      approvalDisparityRatio: ratio(comparable.map((group) => group.approvalRate)),
      averageScoreDisparityRatio: ratio(scoreGroups.map((group) => group.averageScore)),
      definition: 'Disparity ratio is the lower group figure divided by the higher one. 1.00 means the two groups match. This book is six synthetic files, so a gap here is the mix of those files, not a gender weight.',
      files: applications.map((app) => ({
        reference: app.reference,
        name: app.applicantName,
        auditGender: app.auditGender || 'unspecified',
        status: app.status,
        score: app.ai?.score ?? null,
        riskBand: app.ai?.riskBand ?? null,
      })),
    },
  });
}));

function ratio(values) {
  if (values.length < 2) return null;
  const low = Math.min(...values);
  const high = Math.max(...values);
  if (high === 0) return null;
  return round3(low / high);
}

function round3(value) {
  return Math.round(value * 1000) / 1000;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

export default router;
