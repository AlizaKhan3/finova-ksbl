import './env.js';
import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'url';
import { Application, Approval, AuditEvent, Blocklist, DocumentFile, Loan, RegistryCompany, SecurityEvent, User } from './models.js';
import { hmacId } from './documents.js';
import { connectDb, disconnectDb } from './db.js';
import { waitForAi } from './scoring.js';
import { decideApplication, recordPayment, submitApplication } from './workflow.js';

function at(year, month, day) {
  return new Date(Date.UTC(year, month - 1, day, 7, 0, 0));
}

async function payInstallment(loanId, number, officer, shiftDays = 0) {
  const loan = await Loan.findById(loanId);
  const installment = loan.installments.find((row) => row.number === number);
  const paidAt = new Date(installment.dueDate);
  paidAt.setUTCDate(paidAt.getUTCDate() + shiftDays);
  await recordPayment(loan, {
    installmentId: String(installment._id),
    amount: installment.amountDue,
    paidAt,
  }, officer);
}

export async function seed({ force = false } = {}) {
  if (!force && (await User.countDocuments()) > 0) return { seeded: false };
  if (force) {
    await Promise.all([
      User.deleteMany({}),
      Application.deleteMany({}),
      Loan.deleteMany({}),
      AuditEvent.deleteMany({}),
      Approval.deleteMany({}),
      SecurityEvent.deleteMany({}),
      DocumentFile.deleteMany({}),
      RegistryCompany.deleteMany({}),
      Blocklist.deleteMany({}),
    ]);
  }
  const ready = await waitForAi(15000);
  if (!ready) console.warn('Scoring service is offline. Seeded applications will use the points fallback.');

  const borrowerPassword = await bcrypt.hash('Borrower@123', 10);
  const [ayesha, imran, fatima, usman, hina, zainab, tariq, officer] = await User.create([
    { name: 'Ayesha Khan', email: 'borrower@finova.pk', passwordHash: borrowerPassword, role: 'borrower', phone: '0300-1112233', city: 'Karachi' },
    { name: 'Imran Ali', email: 'imran@finova.pk', passwordHash: borrowerPassword, role: 'borrower', phone: '0301-2223344', city: 'Lahore' },
    { name: 'Fatima Bibi', email: 'fatima@finova.pk', passwordHash: borrowerPassword, role: 'borrower', phone: '0302-3334455', city: 'Peshawar' },
    { name: 'Usman Raza', email: 'usman@finova.pk', passwordHash: borrowerPassword, role: 'borrower', phone: '0303-4445566', city: 'Faisalabad' },
    { name: 'Hina Shah', email: 'hina@finova.pk', passwordHash: borrowerPassword, role: 'borrower', phone: '0304-5556677', city: 'Multan' },
    { name: 'Zainab Gul', email: 'zainab@finova.pk', passwordHash: borrowerPassword, role: 'borrower', phone: '0305-6667788', city: 'Quetta' },
    { name: 'Tariq Mehmood', email: 'tariq@finova.pk', passwordHash: borrowerPassword, role: 'borrower', phone: '0306-7778899', city: 'Rawalpindi' },
    { name: 'Bilal Hussain', email: 'officer@finova.pk', passwordHash: await bcrypt.hash('Officer@123', 10), role: 'loan_officer', phone: '0321-7778899', city: 'Lahore' },
    { name: 'Sana Qureshi', email: 'admin@finova.pk', passwordHash: await bcrypt.hash('Admin@123', 10), role: 'admin', phone: '0333-8889900', city: 'Karachi' },
    { name: 'Farah Malik', email: 'manager@finova.pk', passwordHash: await bcrypt.hash('Manager@123', 10), role: 'manager', phone: '0345-1010101', city: 'Lahore', active: true },
  ]);

  const verified = (source) => ({ status: 'verified', source });
  const allVerified = {
    monthlyRevenue: verified('bank_statement'),
    businessExpenses: verified('bank_statement'),
    householdExpenses: verified('bank_statement'),
    existingMonthlyInstallments: verified('bank_statement'),
    mobileWalletTransactions: verified('mobile_wallet'),
    mobileWalletVolume: verified('mobile_wallet'),
    utilityOnTimeRate: verified('utility_bills'),
    existingDebt: verified('bank_statement'),
    pastRepaymentScore: verified('bank_statement'),
    businessAgeMonths: verified('supplier_invoices'),
  };
  console.warn('SEED WIPES every user, application, loan, and audit event in this database. Use a personal MONGO_URI such as mongodb://127.0.0.1:27017/finova_yourname.');
  const file = (user, fields, submittedAt) => submitApplication(user, {
    ...fields,
    consentAt: submittedAt.toISOString(),
    docStatus: 'verified',
    evidence: fields.evidence || allVerified,
    applicantName: user.name,
    phone: user.phone,
    city: user.city,
  }, { submittedAt, reference: fields.reference });

  const usmanApp = await file(usman, {
    reference: 'FIN-1001',
    businessType: 'retail',
    businessAgeMonths: 84,
    monthlyIncome: 125000,
    incomeStability: 92,
    monthlyExpenses: 54000,
    mobileWalletTransactions: 58,
    mobileWalletVolume: 280000,
    utilityOnTimeRate: 97,
    existingDebt: 8000,
    pastRepaymentScore: 95,
    dependents: 1,
    loanAmount: 150000,
    tenureMonths: 12,
    purpose: 'Refit the shop shelves and buy a Ramadan stock of staples.',
    cnic: '33100-1000001-1',
    auditGender: 'man',
  }, at(2026, 6, 1));
  await decideApplication(usmanApp, officer, {
    outcome: 'approved',
    notes: 'Shop books and wallet history match the visit. Disbursed the same day.',
    annualInterestRate: 24,
    disburseNow: true,
    decidedAt: at(2026, 6, 1),
  });
  for (let number = 1; number <= 6; number += 1) {
    await payInstallment(usmanApp.loan, number, officer, 0);
  }

  const ayeshaApp = await file(ayesha, {
    reference: 'FIN-1002',
    businessType: 'tailoring',
    businessAgeMonths: 48,
    monthlyIncome: 72000,
    incomeStability: 78,
    monthlyExpenses: 39000,
    mobileWalletTransactions: 34,
    mobileWalletVolume: 95000,
    utilityOnTimeRate: 90,
    existingDebt: 12000,
    pastRepaymentScore: 84,
    dependents: 2,
    loanAmount: 80000,
    tenureMonths: 12,
    purpose: 'Two more machines and a month of cloth for Eid orders.',
    cnic: '42101-1000002-1',
    auditGender: 'woman',
  }, at(2026, 9, 1));
  await decideApplication(ayeshaApp, officer, {
    outcome: 'approved',
    notes: 'Orders on the phone matched the stated income. Disbursed after the visit.',
    annualInterestRate: 24,
    disburseNow: true,
    decidedAt: at(2026, 9, 1),
  });
  await payInstallment(ayeshaApp.loan, 1, officer, -1);
  await payInstallment(ayeshaApp.loan, 2, officer, 17);

  const zainabApp = await file(zainab, {
    reference: 'FIN-1003',
    businessType: 'agriculture',
    businessAgeMonths: 20,
    monthlyIncome: 38000,
    incomeStability: 42,
    monthlyExpenses: 29000,
    mobileWalletTransactions: 6,
    mobileWalletVolume: 14000,
    utilityOnTimeRate: 58,
    existingDebt: 22000,
    pastRepaymentScore: 46,
    dependents: 5,
    loanAmount: 70000,
    tenureMonths: 9,
    purpose: 'Seed, fertiliser, and diesel for the orchard pump before harvest.',
    cnic: '54400-1000003-1',
    auditGender: 'woman',
  }, at(2026, 8, 1));
  const zainabFresh = await Application.findById(zainabApp.id);
  const seasonalNote = zainabFresh.ai?.recommendation === 'Approve'
    ? 'Seasonal orchard income. Weekly visit scheduled through harvest.'
    : 'Committee override: smaller seasonal loan, with a weekly visit from the Quetta officer. The score is a guide, not a veto.';
  await decideApplication(zainabApp, officer, {
    outcome: 'approved',
    notes: seasonalNote,
    overrideReason: 'Committee override: seasonal orchard income, weekly Quetta visit, score is a guide not a veto.',
    annualInterestRate: 26,
    disburseNow: true,
    decidedAt: at(2026, 8, 1),
  });
  await payInstallment(zainabApp.loan, 1, officer, 0);
  await Loan.updateOne({ _id: zainabApp.loan }, { $set: { reportedMonthlyRevenue: 22000 } });

  const fatimaApp = await file(fatima, {
    reference: 'FIN-1004',
    businessType: 'food',
    businessAgeMonths: 6,
    monthlyIncome: 28000,
    incomeStability: 35,
    monthlyExpenses: 25000,
    mobileWalletTransactions: 4,
    mobileWalletVolume: 8000,
    utilityOnTimeRate: 40,
    existingDebt: 30000,
    pastRepaymentScore: 30,
    dependents: 4,
    loanAmount: 160000,
    tenureMonths: 18,
    purpose: 'A larger tandoor and a rented stall near the university gate.',
    cnic: '17301-1000004-1',
    auditGender: 'woman',
  }, at(2026, 11, 10));
  await decideApplication(fatimaApp, officer, {
    outcome: 'rejected',
    notes: 'The requested amount is large next to kitchen income, and utility payments are irregular. Invited to reapply for PKR 40,000 over 6 months.',
    decidedAt: at(2026, 11, 12),
  });

  await file(hina, {
    reference: 'FIN-1005',
    businessType: 'livestock',
    businessAgeMonths: 36,
    monthlyIncome: 54000,
    incomeStability: 64,
    monthlyExpenses: 31000,
    mobileWalletTransactions: 12,
    mobileWalletVolume: 36000,
    utilityOnTimeRate: 76,
    existingDebt: 10000,
    pastRepaymentScore: 72,
    dependents: 3,
    loanAmount: 90000,
    tenureMonths: 12,
    purpose: 'Four goats and feed through the winter.',
    cnic: '36302-1000005-1',
    auditGender: 'woman',
  }, at(2026, 12, 2)).then((app) => decideApplication(app, officer, {
    outcome: 'approved',
    notes: 'Approved. Hold disbursement until the livestock officer visits on the next market day.',
    annualInterestRate: 24,
    disburseNow: false,
    decidedAt: at(2026, 12, 4),
  }));

  await file(tariq, {
    reference: 'FIN-1007',
    businessType: 'retail',
    businessAgeMonths: 96,
    monthlyIncome: 300000,
    monthlyRevenue: 300000,
    businessExpenses: 190000,
    householdExpenses: 30000,
    existingMonthlyInstallments: 8000,
    incomeStability: 72,
    monthlyExpenses: 220000,
    mobileWalletTransactions: 45,
    mobileWalletVolume: 280000,
    utilityOnTimeRate: 88,
    existingDebt: 40000,
    pastRepaymentScore: 70,
    dependents: 3,
    loanAmount: 500000,
    tenureMonths: 24,
    purpose: 'Open a small restaurant beside the chips shop, using the shop cash flow we already have.',
    cnic: '37405-1000007-1',
    auditGender: 'man',
    evidence: {
      monthlyRevenue: { status: 'self_declared', source: 'self_declared' },
      businessExpenses: { status: 'self_declared', source: 'self_declared' },
      householdExpenses: { status: 'self_declared', source: 'self_declared' },
      existingMonthlyInstallments: { status: 'self_declared', source: 'self_declared' },
      mobileWalletTransactions: { status: 'verified', source: 'mobile_wallet' },
      mobileWalletVolume: { status: 'verified', source: 'mobile_wallet' },
      utilityOnTimeRate: { status: 'verified', source: 'utility_bills' },
      existingDebt: { status: 'self_declared', source: 'self_declared' },
      pastRepaymentScore: { status: 'self_declared', source: 'self_declared' },
      businessAgeMonths: { status: 'verified', source: 'supplier_invoices' },
    },
    expansion: {
      projectedMonthlyRevenue: 180000,
      rent: 25000,
      salaries: 40000,
      utilities: 12000,
      setupCost: 500000,
    },
  }, at(2026, 12, 4));

  await file(imran, {
    reference: 'FIN-1006',
    businessType: 'transport',
    businessAgeMonths: 18,
    monthlyIncome: 52000,
    incomeStability: 58,
    monthlyExpenses: 34000,
    mobileWalletTransactions: 20,
    mobileWalletVolume: 48000,
    utilityOnTimeRate: 71,
    existingDebt: 18000,
    pastRepaymentScore: 63,
    dependents: 3,
    loanAmount: 110000,
    tenureMonths: 12,
    purpose: 'Engine overhaul for the rickshaw before the wedding season.',
    cnic: '35202-1000006-1',
    auditGender: 'man',
  }, at(2026, 12, 3));

  await RegistryCompany.create([
    { companyNumber: '1000001', legalName: 'Mehmood Foods', companyType: 'smc', status: 'active', incorporationDate: '2019-04-02', directors: ['Tariq Mehmood'] },
    { companyNumber: '1000002', legalName: 'Struck Goods', companyType: 'private', status: 'struck_off', incorporationDate: '2014-01-11', directors: ['Nadeem Riaz'] },
    { companyNumber: '1000003', legalName: 'Near Miss Traders', companyType: 'private', status: 'active', incorporationDate: '2018-08-19', directors: ['Hina Shah'] },
    { companyNumber: '1000004', legalName: 'Canal Tailors', companyType: 'smc', status: 'active', incorporationDate: '2020-02-02', directors: ['Ayesha Khan'] },
    { companyNumber: '1000005', legalName: 'Dormant Orchard', companyType: 'private', status: 'dormant', incorporationDate: '2012-06-06', directors: ['Zainab Gul'] },
    { companyNumber: '1000006', legalName: 'Rickshaw Works', companyType: 'smc', status: 'active', incorporationDate: '2017-11-03', directors: ['Imran Ali'] },
    { companyNumber: '1000007', legalName: 'Multan Livestock', companyType: 'private', status: 'active', incorporationDate: '2016-03-14', directors: ['Hina Shah'] },
    { companyNumber: '1000008', legalName: 'Faisal Retail', companyType: 'smc', status: 'active', incorporationDate: '2015-09-09', directors: ['Usman Raza'] },
    { companyNumber: '1000009', legalName: 'Quetta Harvest', companyType: 'private', status: 'active', incorporationDate: '2013-12-12', directors: ['Zainab Gul'] },
    { companyNumber: '1000010', legalName: 'Peshawar Kitchen', companyType: 'smc', status: 'active', incorporationDate: '2021-01-20', directors: ['Fatima Bibi'] },
  ]);
  await Blocklist.create({
    type: 'cnic',
    hmac: hmacId('99999-0000000-0'),
    reason: 'DEMO_HOLD',
    addedBy: 'seed',
    addedAt: new Date(),
    status: 'active',
  });
  console.log('Demo users');
  console.log('  borrower@finova.pk  Borrower@123   Ayesha Khan');
  console.log('  tariq@finova.pk     Borrower@123   Tariq Mehmood, chips shop');
  console.log('  officer@finova.pk   Officer@123    Bilal Hussain');
  console.log('  admin@finova.pk     Admin@123      Sana Qureshi');
  console.log('  manager@finova.pk   Manager@123    Farah Malik, checker');
  return { seeded: true };
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isCli) {
  await connectDb({ allowMemory: false });
  await seed({ force: process.argv.includes('--force') });
  await disconnectDb();
  console.log('Demo data reset.');
}
