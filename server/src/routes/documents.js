import { Router } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { Application, DocumentFile } from '../models.js';
import { requireAuth, requireRole } from '../auth.js';
import { httpError, wrap } from '../http.js';
import { isStaff } from '../approvals.js';
import { declaredRows, publicDocument, saveDocument, uploadDir } from '../documents.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: (Number(process.env.MAX_UPLOAD_MB || 5) * 1024 * 1024) + 1024 },
});

function staff(user) {
  return isStaff(user);
}

router.post('/applications/:id/documents', requireAuth, upload.single('file'), wrap(async (req, res) => {
  const app = await Application.findById(req.params.id);
  if (!app) throw httpError(404, 'Application not found.');
  if (!staff(req.user) && String(app.borrower) !== req.user.id) throw httpError(403, 'You cannot add documents to this file.');
  const doc = await saveDocument(app, req.user, {
    buffer: req.file?.buffer,
    originalName: req.file?.originalname,
    type: req.body?.type,
    registrationNumber: req.body?.registrationNumber,
  });
  res.status(201).json({ document: publicDocument(doc, { staff: staff(req.user) }) });
}));

router.get('/applications/:id/documents', requireAuth, wrap(async (req, res) => {
  const app = await Application.findById(req.params.id);
  if (!app) throw httpError(404, 'Application not found.');
  if (!staff(req.user) && String(app.borrower) !== req.user.id) throw httpError(403, 'You cannot open these documents.');
  const documents = await DocumentFile.find({ applicationId: String(app.id) }).sort({ createdAt: 1 });
  res.json({
    documents: documents.map((doc) => publicDocument(doc, { staff: staff(req.user) })),
    docStatus: app.docStatus,
    applicantType: app.applicantType,
  });
}));

router.get('/documents/:id', requireAuth, requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const doc = await DocumentFile.findById(req.params.id);
  if (!doc) throw httpError(404, 'Document not found.');
  const app = await Application.findById(doc.applicationId);
  if (!app) throw httpError(404, 'Application not found.');
  const extracted = doc.extracted || { source: 'none', confidence: 0, fields: {} };
  res.json({
    document: publicDocument(doc, { staff: true }),
    application: {
      id: app.id,
      reference: app.reference,
      applicantName: app.applicantName,
    },
    declared: declaredRows(app, doc.type),
    extracted: {
      source: extracted.source || 'none',
      confidence: extracted.confidence ?? 0,
      fields: extracted.fields || {},
    },
    registryLabel: 'Simulated registry (demo)',
  });
}));

router.get('/documents/:id/file', requireAuth, wrap(async (req, res) => {
  const doc = await DocumentFile.findById(req.params.id);
  if (!doc) throw httpError(404, 'Document not found.');
  const app = await Application.findById(doc.applicationId);
  if (!app) throw httpError(404, 'Application not found.');
  if (!staff(req.user) && String(app.borrower) !== req.user.id) throw httpError(403, 'You cannot download this document.');
  doc.accessLog.push({ userId: req.user.id, at: new Date(), action: 'download' });
  await doc.save();
  const file = path.join(uploadDir, doc.storageKey);
  if (!fs.existsSync(file)) throw httpError(404, 'Document file is missing.');
  res.setHeader('Content-Type', doc.mime || 'application/octet-stream');
  res.setHeader('Content-Disposition', 'attachment');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(file).pipe(res);
}));

router.post('/documents/:id/review', requireAuth, requireRole('loan_officer', 'manager', 'admin'), wrap(async (req, res) => {
  const doc = await DocumentFile.findById(req.params.id);
  if (!doc) throw httpError(404, 'Document not found.');
  const decision = req.body?.decision;
  if (!['verified', 'rejected', 'fraud_suspected'].includes(decision)) throw httpError(400, 'decision must be verified, rejected, or fraud_suspected.');
  const note = String(req.body?.note || '').trim();
  if (note.length < 8) throw httpError(400, 'note must explain the document review.');
  doc.status = decision === 'verified' ? 'verified' : decision === 'fraud_suspected' ? 'fraud_confirmed' : 'rejected';
  doc.review = { makerId: req.user.id, decision, note, at: new Date() };
  await doc.save();
  const app = await Application.findById(doc.applicationId);
  if (app && decision === 'fraud_suspected') {
    app.status = 'on_hold';
    app.docStatus = 'fraud_suspected';
    app.holdReason = note;
    await app.save();
  }
  res.json({ document: publicDocument(doc, { staff: true }) });
}));

export default router;
