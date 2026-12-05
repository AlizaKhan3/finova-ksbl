import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['borrower', 'loan_officer', 'manager', 'admin'], required: true },
    phone: { type: String, default: '' },
    city: { type: String, default: '' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

const decisionSchema = new mongoose.Schema(
  {
    outcome: { type: String, enum: ['approved', 'rejected'] },
    notes: { type: String, default: '' },
    overrideReason: { type: String, default: '' },
    annualInterestRate: { type: Number, default: null },
    officer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    decidedAt: Date,
  },
  { _id: false },
);

const applicationSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    borrower: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    applicantName: { type: String, required: true },
    phone: String,
    city: String,
    cnic: { type: String, default: '' },
    auditGender: { type: String, enum: ['woman', 'man', 'unspecified'], default: 'unspecified' },
    applicantType: { type: String, enum: ['individual', 'sole_proprietor', 'registered_company'], default: 'individual' },
    company: { type: mongoose.Schema.Types.Mixed, default: null },
    version: { type: Number, default: 1 },
    docStatus: { type: String, default: 'none' },
    holdReason: { type: String, default: '' },
    businessType: { type: String, required: true },
    businessAgeMonths: Number,
    monthlyIncome: Number,
    monthlyRevenue: Number,
    businessExpenses: Number,
    householdExpenses: Number,
    existingMonthlyInstallments: Number,
    incomeStability: Number,
    monthlyExpenses: Number,
    mobileWalletTransactions: Number,
    mobileWalletVolume: Number,
    utilityOnTimeRate: Number,
    existingDebt: Number,
    pastRepaymentScore: Number,
    dependents: Number,
    loanAmount: Number,
    tenureMonths: Number,
    purpose: String,
    consentAt: Date,
    evidence: { type: mongoose.Schema.Types.Mixed, default: {} },
    expansion: { type: mongoose.Schema.Types.Mixed, default: null },
    walletLink: { type: mongoose.Schema.Types.Mixed, default: null },
    evidenceHistory: { type: mongoose.Schema.Types.Mixed, default: [] },
    status: {
      type: String,
      enum: ['submitted', 'under_review', 'pending_approval', 'approved', 'rejected', 'disbursed', 'on_hold', 'returned_for_correction'],
      default: 'submitted',
      index: true,
    },
    ai: { type: mongoose.Schema.Types.Mixed },
    decision: decisionSchema,
    loan: { type: mongoose.Schema.Types.ObjectId, ref: 'Loan' },
  },
  { timestamps: true },
);

const installmentSchema = new mongoose.Schema({
  number: Number,
  dueDate: Date,
  amountDue: Number,
  principalPart: Number,
  interestPart: Number,
  amountPaid: { type: Number, default: 0 },
  paidAt: Date,
  status: { type: String, default: 'pending' },
});

const paymentSchema = new mongoose.Schema({
  installmentNumber: Number,
  amount: Number,
  paidAt: Date,
    recordedStatus: String,
    reversedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
});

const loanSchema = new mongoose.Schema(
  {
    application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true },
    borrower: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    officer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reference: String,
    principal: Number,
    tenureMonths: Number,
    annualInterestRate: Number,
    emi: Number,
    outstanding: Number,
    totalPaid: { type: Number, default: 0 },
    status: { type: String, enum: ['approved', 'active', 'closed'], default: 'approved', index: true },
    approvedAt: Date,
    disbursedAt: Date,
    reportedMonthlyRevenue: Number,
    warningAck: { type: mongoose.Schema.Types.Mixed, default: null },
    installments: [installmentSchema],
    payments: [paymentSchema],
  },
  { timestamps: true },
);

const auditSchema = new mongoose.Schema(
  {
    eventType: { type: String, required: true, index: true },
    entityType: { type: String, required: true },
    entityId: { type: String, required: true, index: true },
    applicationId: { type: String, index: true },
    loanId: String,
    payload: mongoose.Schema.Types.Mixed,
    canonical: String,
    hash: { type: String, required: true },
    memo: String,
    signature: String,
    mode: { type: String, enum: ['solana', 'mock'], default: 'mock' },
    chainError: { type: String, default: '' },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    demo: {
      tampered: { type: Boolean, default: false },
      originalLoanAmount: Number,
    },
  },
  { timestamps: true },
);

const approvalSchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String, required: true, index: true },
    applicationId: { type: String, index: true },
    proposedPayload: mongoose.Schema.Types.Mixed,
    proposalHash: String,
    targetHash: String,
    amount: Number,
    tierRequired: { type: String, enum: ['officer', 'manager'], default: 'officer' },
    makerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    makerNote: { type: String, default: '' },
    proposedAt: Date,
    checkerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    checkerNote: { type: String, default: '' },
    checkedAt: Date,
    status: { type: String, default: 'pending', index: true },
    previousApprovalId: String,
    cycle: { type: Number, default: 1 },
    aiSnapshot: mongoose.Schema.Types.Mixed,
    docSnapshot: mongoose.Schema.Types.Mixed,
    demo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

const securityEventSchema = new mongoose.Schema(
  {
    actorId: String,
    action: String,
    code: String,
    entityId: String,
    at: Date,
  },
  { timestamps: true },
);

const documentSchema = new mongoose.Schema(
  {
    applicationId: { type: String, required: true, index: true },
    borrowerId: String,
    type: { type: String, required: true },
    storageKey: String,
    mime: String,
    sizeBytes: Number,
    originalName: { type: String, default: '' },
    fileHash: { type: String, index: true },
    uploadedBy: String,
    uploadedAt: Date,
    extracted: { type: mongoose.Schema.Types.Mixed, default: () => ({ source: 'none', confidence: 0, fields: {} }) },
    registry: { type: mongoose.Schema.Types.Mixed, default: null },
    flags: { type: [mongoose.Schema.Types.Mixed], default: [] },
    riskScore: { type: Number, default: 0 },
    riskLevel: { type: String, default: 'low' },
    status: { type: String, default: 'checked' },
    borrowerMessage: { type: String, default: '' },
    review: { type: mongoose.Schema.Types.Mixed, default: null },
    accessLog: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  { timestamps: true },
);

const registryCompanySchema = new mongoose.Schema(
  {
    companyNumber: { type: String, index: true },
    legalName: String,
    companyType: String,
    status: String,
    incorporationDate: String,
    directors: { type: [String], default: [] },
  },
  { timestamps: true },
);

const blocklistSchema = new mongoose.Schema(
  {
    type: String,
    hmac: { type: String, index: true },
    reason: String,
    addedBy: String,
    addedAt: Date,
    status: { type: String, default: 'active' },
  },
  { timestamps: true },
);

export const User = mongoose.model('User', userSchema);
export const DocumentFile = mongoose.model('DocumentFile', documentSchema);
export const RegistryCompany = mongoose.model('RegistryCompany', registryCompanySchema);
export const Blocklist = mongoose.model('Blocklist', blocklistSchema);
export const Approval = mongoose.model('Approval', approvalSchema);
export const SecurityEvent = mongoose.model('SecurityEvent', securityEventSchema);
export const Application = mongoose.model('Application', applicationSchema);
export const Loan = mongoose.model('Loan', loanSchema);
export const AuditEvent = mongoose.model('AuditEvent', auditSchema);

export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone || '',
    city: user.city || '',
  };
}
