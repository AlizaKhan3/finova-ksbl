import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Application, Blocklist, DocumentFile, RegistryCompany } from './models.js';
import { httpError } from './http.js';
import { recordAudit } from './audit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Vercel's filesystem is read-only except /tmp (and /tmp does not persist between invocations).
export const uploadDir = process.env.UPLOAD_DIR || (process.env.VERCEL ? '/tmp/finova-uploads' : path.join(__dirname, '../uploads'));

const REQUIRED = {
  individual: ['cnic_front', 'cnic_back'],
  sole_proprietor: ['cnic_front', 'cnic_back'],
  registered_company: ['cnic_front', 'company_registration', 'ntn_certificate'],
};

const CRITICAL_TYPES = new Set(['cnic_front', 'cnic_back', 'company_registration', 'ntn_certificate']);

export function requiredTypes(applicantType) {
  return REQUIRED[applicantType] || REQUIRED.individual;
}

function hmacId(value) {
  const secret = process.env.BLOCKLIST_HMAC_SECRET || 'finova-demo-blocklist';
  return crypto.createHmac('sha256', secret).update(String(value || '').trim().toLowerCase()).digest('hex');
}

export function sniff(buffer) {
  if (buffer.length >= 4 && buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) return 'application/pdf';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
  return '';
}

function normaliseName(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .replace(/\b(pvt|private|ltd|limited|smc)\b/g, ' ')
    .replace(/\b(muhammad|mohammad|mohd|md)\b/g, 'muhammad')
    .replace(/\b(ahmed|ahmad)\b/g, 'ahmad')
    .replace(/\b(hussain|hussein)\b/g, 'hussain')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSimilarity(left, right) {
  const a = new Set(normaliseName(left).split(' ').filter(Boolean));
  const b = new Set(normaliseName(right).split(' ').filter(Boolean));
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const token of a) if (b.has(token)) shared += 1;
  return (2 * shared) / (a.size + b.size);
}

function riskOf(flags) {
  const critical = flags.filter((flag) => flag.severity === 'critical').length;
  const warn = flags.filter((flag) => flag.severity === 'warn').length;
  const riskScore = 40 * critical + 15 * warn;
  const riskLevel = riskScore >= 40 ? 'high' : riskScore >= 15 ? 'medium' : 'low';
  return { riskScore, riskLevel };
}

async function refreshDocStatus(app) {
  const docs = await DocumentFile.find({ applicationId: String(app.id) });
  const required = requiredTypes(app.applicantType);
  const missing = required.filter((type) => !docs.some((doc) => doc.type === type && !['rejected', 'auto_rejected'].includes(doc.status)));
  if (docs.some((doc) => doc.flags?.some((flag) => flag.code === 'DUPLICATE_FILE_OTHER_BORROWER' || flag.code === 'BLOCKLISTED'))) {
    app.docStatus = 'fraud_suspected';
    app.status = app.status === 'disbursed' ? app.status : 'on_hold';
    app.holdReason = 'A document flag needs a manager before this file can move.';
  } else if (missing.length) app.docStatus = 'incomplete';
  else if (docs.some((doc) => doc.status === 'needs_review')) app.docStatus = 'pending_review';
  else app.docStatus = 'verified';
  await app.save();
}

export async function documentsBlockApproval(app) {
  const on = ['1', 'true', 'yes'].includes(String(process.env.DOC_VERIFICATION_ENABLED || '').toLowerCase());
  if (!on) return null;
  if ((app.docStatus === 'verified' || app.docStatus === 'none') && !(await DocumentFile.exists({ applicationId: String(app.id) }))) return null;
  const docs = await DocumentFile.find({ applicationId: String(app.id) });
  const required = requiredTypes(app.applicantType || 'individual');
  const missing = required.filter((type) => !docs.some((doc) => doc.type === type && !['rejected', 'auto_rejected'].includes(doc.status)));
  if (missing.length) return 'DOCUMENTS_INCOMPLETE';
  if (app.status === 'on_hold' || app.docStatus === 'fraud_suspected') return 'Application is on hold.';
  return null;
}

export async function saveDocument(app, user, { buffer, originalName, type, registrationNumber }) {
  const allowed = ['cnic_front', 'cnic_back', 'company_registration', 'ntn_certificate', 'utility_bill', 'wallet_statement', 'bank_statement', 'business_photo', 'rent_agreement', 'authority_letter', 'other'];
  if (!allowed.includes(type)) throw httpError(400, 'type is not a known document type.');
  const max = Number(process.env.MAX_UPLOAD_MB || 5) * 1024 * 1024;
  if (!buffer?.length) throw httpError(400, 'file is required.');
  if (buffer.length > max) throw httpError(413, 'file is larger than the 5 MB limit.');
  const count = await DocumentFile.countDocuments({ applicationId: String(app.id) });
  if (count >= 10) throw httpError(400, 'This application already has 10 documents.');
  const mime = sniff(buffer);
  if (!mime) throw httpError(400, 'file must be a PDF, JPG, or PNG. The contents do not match an allowed type.');
  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
  const flags = [];
  const same = await DocumentFile.findOne({ applicationId: String(app.id), fileHash });
  if (same) flags.push({ code: 'DUPLICATE_FILE_SAME_APP', severity: 'info', message: 'This exact file is already on the application.', evidence: fileHash.slice(0, 12) });
  const other = await DocumentFile.findOne({ fileHash, applicationId: { $ne: String(app.id) } });
  if (other) flags.push({ code: 'DUPLICATE_FILE_OTHER_BORROWER', severity: 'critical', message: 'This file hash is already on another borrower’s application.', evidence: other.applicationId });
  if (await Blocklist.findOne({ hmac: hmacId(fileHash), status: 'active' })) {
    flags.push({ code: 'BLOCKLISTED', severity: 'critical', message: 'This file hash is on the blocklist.', evidence: 'hmac' });
  }
  let registry = { status: 'not_applicable', checkedAt: new Date().toISOString() };
  if (type === 'company_registration') {
    const number = String(registrationNumber || app.company?.registrationNumber || '').trim();
    const pattern = new RegExp(process.env.COMPANY_REG_REGEX || '^\\d{7}$');
    if (!pattern.test(number)) {
      flags.push({ code: 'NUMBER_FORMAT_INVALID', severity: 'critical', message: 'The registration number does not match the expected format.', evidence: 'format' });
      registry = { status: 'not_found', checkedAt: new Date().toISOString() };
    } else {
      const company = await RegistryCompany.findOne({ companyNumber: number });
      if (!company) {
        flags.push({ code: 'REG_NOT_FOUND', severity: 'critical', message: 'Simulated registry (demo) has no company with that number.', evidence: number });
        registry = { status: 'not_found', checkedAt: new Date().toISOString() };
      } else if (company.status !== 'active') {
        flags.push({ code: 'REG_STATUS_INACTIVE', severity: 'critical', message: `Simulated registry (demo) lists this company as ${company.status}.`, evidence: company.status });
        registry = { status: 'inactive', matchedCompanyId: String(company.id), checkedAt: new Date().toISOString() };
      } else {
        const similarity = tokenSimilarity(app.company?.legalName || app.applicantName, company.legalName);
        const fail = Number(process.env.NAME_MATCH_FAIL || 0.8);
        const warn = Number(process.env.NAME_MATCH_WARN || 0.92);
        if (similarity < fail) flags.push({ code: 'NAME_MISMATCH', severity: 'critical', message: `Name is far from the registry: “${company.legalName}”.`, evidence: String(similarity) });
        else if (similarity < warn) flags.push({ code: 'NAME_MISMATCH', severity: 'warn', message: `Name is close to “${company.legalName}” but not the same.`, evidence: String(similarity) });
        registry = { status: 'found', matchedCompanyId: String(company.id), checkedAt: new Date().toISOString(), label: 'Simulated registry (demo)' };
      }
    }
  }
  flags.push({ code: 'LOW_OCR_CONFIDENCE', severity: 'warn', message: 'No extraction key is set, so fields were not read from the file.', evidence: 'source=none' });
  const { riskScore, riskLevel } = riskOf(flags);
  const auto = flags.some((flag) => flag.code === 'REG_NOT_FOUND' || flag.code === 'NUMBER_FORMAT_INVALID');
  const status = auto ? 'auto_rejected' : 'needs_review';
  fs.mkdirSync(uploadDir, { recursive: true });
  const storageKey = crypto.randomBytes(16).toString('hex');
  fs.writeFileSync(path.join(uploadDir, storageKey), buffer);
  const doc = await DocumentFile.create({
    applicationId: String(app.id),
    borrowerId: String(app.borrower),
    type,
    storageKey,
    mime,
    sizeBytes: buffer.length,
    originalName: path.basename(String(originalName || 'upload')).replace(/[^\w.\- ]/g, '').slice(0, 80),
    fileHash,
    uploadedBy: String(user.id),
    uploadedAt: new Date(),
    extracted: { source: 'none', confidence: 0, fields: {} },
    registry,
    flags,
    riskScore,
    riskLevel,
    status,
    borrowerMessage: auto ? 'We could not verify this document. Please upload a valid one or contact the office.' : '',
  });
  if (other) {
    const otherApp = await Application.findById(other.applicationId);
    if (otherApp && otherApp.status !== 'disbursed') {
      otherApp.status = 'on_hold';
      otherApp.holdReason = 'A document on this file matches another borrower.';
      await otherApp.save();
    }
  }
  await refreshDocStatus(app);
  await recordAudit({
    eventType: 'document_uploaded',
    entityType: 'document',
    entityId: doc.id,
    applicationId: app.id,
    payload: {
      event: 'document_uploaded',
      documentId: String(doc.id),
      applicationId: String(app.id),
      type,
      fileHash,
      riskLevel,
    },
    actorId: user.id,
  });
  return doc;
}

export function declaredRows(app, type) {
  const money = (value) => (value == null || value === '' ? '—' : `PKR ${Math.round(Number(value)).toLocaleString('en-PK')}`);
  const rows = [
    ['Applicant', app.applicantName],
    ['Reference', app.reference],
    ['Business', app.businessType],
  ];
  const extra = {
    cnic_front: [['Name on the file', app.applicantName], ['CNIC on the file', app.cnic || 'Not provided']],
    cnic_back: [['CNIC on the file', app.cnic || 'Not provided']],
    utility_bill: [['Utility bills on time', `${app.utilityOnTimeRate}%`]],
    wallet_statement: [['Wallet transfers / month', String(app.mobileWalletTransactions ?? '—')], ['Wallet volume / month', money(app.mobileWalletVolume)]],
    bank_statement: [['Monthly income', money(app.monthlyIncome)], ['Monthly expenses', money(app.monthlyExpenses)]],
    company_registration: [['Legal name', app.company?.legalName || '—'], ['Registration number', app.company?.registrationNumber || '—']],
    ntn_certificate: [['NTN on the file', app.company?.ntn || '—']],
    rent_agreement: [['City on the file', app.city || '—']],
    business_photo: [['Business', app.businessType], ['Months in business', String(app.businessAgeMonths ?? '—')]],
  };
  return [...rows, ...(extra[type] || [])].map(([label, value]) => ({ label, value: value == null || value === '' ? '—' : String(value) }));
}

export function publicDocument(doc, { staff }) {
  if (!staff) {
    return {
      id: doc.id,
      type: doc.type,
      status: doc.status,
      message: doc.borrowerMessage || (doc.status === 'needs_review' ? 'Received. The branch will review it.' : ''),
    };
  }
  return {
    ...doc.toObject(),
    id: doc.id,
    registryLabel: doc.registry?.status && doc.registry.status !== 'not_applicable' ? 'Simulated registry (demo)' : '',
  };
}

export { CRITICAL_TYPES, hmacId };
