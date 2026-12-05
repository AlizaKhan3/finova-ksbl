import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['borrower', 'loan_officer', 'admin'], required: true },
    phone: { type: String, default: '' },
    city: { type: String, default: '' },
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
    status: {
      type: String,
      enum: ['submitted', 'approved', 'rejected', 'disbursed'],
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

export const User = mongoose.model('User', userSchema);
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
