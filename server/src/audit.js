import './env.js';
import crypto from 'crypto';
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from '@solana/web3.js';
import bs58 from 'bs58';
import { Approval, AuditEvent, Application, DocumentFile, Loan } from './models.js';
import { asInt, idOf, round2 } from './money.js';
import { httpError } from './http.js';

const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

export function canonical(value) {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (typeof value === 'number') return JSON.stringify(Number.isFinite(value) ? value : null);
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonical(item)).join(',')}]`;
  const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
}

export function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

export function submittedPayload(app) {
  return {
    event: 'application_submitted',
    applicationId: idOf(app),
    reference: app.reference,
    borrowerId: idOf(app.borrower),
    businessType: app.businessType,
    businessAgeMonths: asInt(app.businessAgeMonths),
    monthlyIncome: round2(app.monthlyIncome),
    incomeStability: asInt(app.incomeStability),
    monthlyExpenses: round2(app.monthlyExpenses),
    mobileWalletTransactions: asInt(app.walletLink?.declared?.mobileWalletTransactions ?? app.mobileWalletTransactions),
    mobileWalletVolume: round2(app.walletLink?.declared?.mobileWalletVolume ?? app.mobileWalletVolume),
    utilityOnTimeRate: asInt(app.utilityOnTimeRate),
    existingDebt: round2(app.existingDebt),
    pastRepaymentScore: asInt(app.pastRepaymentScore),
    dependents: asInt(app.dependents),
    loanAmount: round2(app.loanAmount),
    tenureMonths: asInt(app.tenureMonths),
    purpose: app.purpose || '',
    monthlyRevenue: round2(app.monthlyRevenue ?? app.monthlyIncome),
    businessExpenses: round2(app.businessExpenses ?? 0),
    householdExpenses: round2(app.householdExpenses ?? 0),
    existingMonthlyInstallments: round2(app.existingMonthlyInstallments ?? 0),
  };
}

export function walletLinkedPayload(app) {
  const link = app.walletLink || {};
  return {
    event: 'wallet_linked',
    applicationId: idOf(app),
    provider: link.provider || '',
    walletHmac: link.hmac || '',
  };
}

const isoOrEmpty = (value) => (value ? new Date(value).toISOString() : '');

// When rebuilding an older event, `at` picks the matching verification from the history, not the latest one.
export function evidencePayload(app, field, at) {
  const history = Array.isArray(app.evidenceHistory) ? app.evidenceHistory : [];
  const past = at ? history.find((row) => row.field === field && isoOrEmpty(row.verifiedAt) === at) : null;
  const row = past || app.evidence?.[field] || {};
  return {
    event: 'evidence_verified',
    applicationId: idOf(app),
    reference: app.reference,
    field,
    status: row.status || 'self_declared',
    source: row.source || '',
    note: (row.note || '').trim(),
    verifiedAt: row.verifiedAt ? new Date(row.verifiedAt).toISOString() : '',
    officerId: row.officerId ? String(row.officerId) : '',
  };
}

export function decisionPayload(app) {
  const outcome = app.decision?.outcome;
  return {
    event: outcome === 'approved' ? 'application_approved' : 'application_rejected',
    applicationId: idOf(app),
    reference: app.reference,
    outcome,
    notes: (app.decision?.notes || '').trim(),
    officerId: idOf(app.decision?.officer),
    aiScore: app.ai?.score ?? null,
    riskBand: app.ai?.riskBand || '',
    loanAmount: round2(app.loanAmount),
    annualInterestRate: app.decision?.annualInterestRate ?? null,
    overrideReason: (app.decision?.overrideReason || '').trim(),
  };
}

export function disbursementPayload(loan) {
  return {
    event: 'loan_disbursed',
    loanId: idOf(loan),
    applicationId: idOf(loan.application),
    borrowerId: idOf(loan.borrower),
    principal: round2(loan.principal),
    tenureMonths: asInt(loan.tenureMonths),
    annualInterestRate: round2(loan.annualInterestRate),
    emi: round2(loan.emi),
    disbursedAt: new Date(loan.disbursedAt).toISOString(),
  };
}

export function repaymentPayload(loan, payment) {
  return {
    event: 'repayment_recorded',
    loanId: idOf(loan),
    applicationId: idOf(loan.application),
    paymentId: idOf(payment),
    installmentNumber: asInt(payment.installmentNumber),
    amount: round2(payment.amount),
    paidAt: new Date(payment.paidAt).toISOString(),
    recordedStatus: payment.recordedStatus,
  };
}

export function loadKeypair() {
  const inline = (process.env.SOLANA_SECRET_KEY || '').trim();
  if (!inline) return null;
  try {
    const bytes = inline.startsWith('[')
      ? Uint8Array.from(JSON.parse(inline))
      : bs58.decode(inline);
    return Keypair.fromSecretKey(bytes);
  } catch (error) {
    console.error(`SOLANA_SECRET_KEY could not be parsed: ${error.message}`);
    return null;
  }
}

function rpcUrl() {
  return process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';
}

function withTimeout(promise, ms, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms)),
  ]);
}

async function anchor(memo) {
  const keypair = loadKeypair();
  if (!keypair) {
    return mockAnchor(memo, 'SOLANA_SECRET_KEY is not set. Hash stored locally.');
  }
  const connection = new Connection(rpcUrl(), 'confirmed');
  try {
    const balance = await withTimeout(
      connection.getBalance(keypair.publicKey),
      8000,
      'Solana RPC timed out while checking the wallet balance',
    );
    if (balance < 5000) {
      return mockAnchor(memo, 'Devnet wallet does not have enough SOL. Run npm run solana:setup --prefix server, then restart the API.');
    }
    const instruction = new TransactionInstruction({
      programId: MEMO_PROGRAM_ID,
      keys: [{ pubkey: keypair.publicKey, isSigner: true, isWritable: false }],
      data: Buffer.from(memo, 'utf8'),
    });
    const transaction = new Transaction().add(instruction);
    const signature = await withTimeout(
      sendAndConfirmTransaction(connection, transaction, [keypair], {
        commitment: 'confirmed',
        preflightCommitment: 'confirmed',
      }),
      25000,
      'Solana confirmation timed out',
    );
    return { mode: 'solana', signature, memo, chainError: '' };
  } catch (error) {
    console.warn(`Solana memo failed, storing a local anchor: ${error.message}`);
    return mockAnchor(memo, error.message);
  }
}

function mockAnchor(memo, chainError) {
  return {
    mode: 'mock',
    signature: `mock_${sha256(memo).slice(0, 32)}`,
    memo,
    chainError,
  };
}

export async function recordAudit({ eventType, entityType, entityId, applicationId, loanId, payload, actorId, createdAt }) {
  const encoded = canonical(payload);
  const hash = sha256(encoded);
  const memo = `FINOVA|v1|${eventType}|${entityId}|${hash}`;
  const chain = await anchor(memo);
  const doc = await AuditEvent.create({
    eventType,
    entityType,
    entityId: String(entityId),
    applicationId: applicationId ? String(applicationId) : undefined,
    loanId: loanId ? String(loanId) : undefined,
    payload,
    canonical: encoded,
    hash,
    memo,
    signature: chain.signature,
    mode: chain.mode,
    chainError: chain.chainError || '',
    actor: actorId || undefined,
  });
  if (createdAt) {
    await AuditEvent.collection.updateOne(
      { _id: doc._id },
      { $set: { createdAt, updatedAt: createdAt } },
    );
    doc.createdAt = createdAt;
  }
  return doc;
}

async function rebuildPayload(event) {
  if (event.eventType === 'document_uploaded') {
    const doc = await DocumentFile.findById(event.entityId);
    if (!doc) return null;
    return {
      event: 'document_uploaded',
      documentId: String(doc.id),
      applicationId: doc.applicationId,
      type: doc.type,
      fileHash: doc.fileHash,
      riskLevel: doc.riskLevel,
    };
  }
  if (String(event.eventType || '').startsWith('approval_')) {
    const approval = await Approval.findById(event.entityId);
    if (!approval) return null;
    const mod = await import('./approvals.js');
    if (event.eventType === 'approval_proposed') return mod.approvalProposedPayload(approval);
    return mod.approvalDecidedPayload(approval, event.eventType);
  }
  if (event.eventType === 'wallet_linked') {
    const app = await Application.findById(event.applicationId || event.entityId);
    if (!app) return null;
    return walletLinkedPayload(app);
  }
  if (event.eventType === 'application_submitted' || event.eventType === 'application_approved' || event.eventType === 'application_rejected' || event.eventType === 'evidence_verified') {
    const app = await Application.findById(event.applicationId || event.entityId);
    if (!app) return null;
    if (event.eventType === 'application_submitted') return submittedPayload(app);
    if (event.eventType === 'evidence_verified') return evidencePayload(app, event.payload?.field, event.payload?.verifiedAt);
    return decisionPayload(app);
  }
  const loan = await Loan.findById(event.loanId || event.entityId);
  if (!loan) return null;
  if (event.eventType === 'loan_disbursed') return disbursementPayload(loan);
  if (event.eventType === 'repayment_recorded') {
    const payment = loan.payments.id(event.payload?.paymentId);
    if (!payment) return null;
    return repaymentPayload(loan, payment);
  }
  return null;
}

async function readChainMemo(signature) {
  const connection = new Connection(rpcUrl(), 'confirmed');
  const tx = await withTimeout(
    connection.getTransaction(signature, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 }),
    8000,
    'Solana RPC timed out while reading the memo',
  );
  if (!tx) return { matchText: '', missing: true };
  const logs = tx.meta?.logMessages || [];
  return { matchText: logs.join('\n'), missing: false };
}

export async function verifyAudit(event) {
  const rebuilt = await rebuildPayload(event);
  if (!rebuilt) {
    return {
      status: 'tampered',
      summary: 'The live record for this event is missing, so it no longer matches the anchor.',
      recomputedHash: null,
      storedHash: event.hash,
      localMatch: false,
      mode: event.mode,
      chain: { checked: false },
    };
  }
  const recomputedHash = sha256(canonical(rebuilt));
  const localMatch = recomputedHash === event.hash;
  const chain = { checked: false, match: null, error: '' };
  if (event.mode === 'solana' && event.signature && !String(event.signature).startsWith('mock_')) {
    chain.checked = true;
    try {
      const memo = await readChainMemo(event.signature);
      chain.missing = memo.missing;
      chain.match = !memo.missing && memo.matchText.includes(event.hash);
      if (memo.missing) chain.error = 'Transaction was not found on the configured RPC.';
    } catch (error) {
      chain.error = error.message;
    }
  }

  let status = 'intact';
  if (!localMatch) status = 'tampered';
  else if (chain.checked && chain.error) status = 'unverified';
  else if (chain.checked && chain.match === false) status = 'tampered';

  let summary;
  if (status === 'tampered' && !localMatch) {
    summary = 'Tampered. Recomputing the hash from the live database record does not match the anchored hash.';
  } else if (status === 'tampered') {
    summary = 'Tampered. The database still matches the stored hash, but the Solana memo does not.';
  } else if (status === 'unverified') {
    summary = `The live record matches the stored hash, but Solana could not be read (${chain.error}).`;
  } else if (event.mode === 'mock') {
    summary = 'Intact. The live record matches the local anchor. No Solana key is configured, so this hash is not on devnet yet.';
  } else {
    summary = 'Intact. The live record matches the hash stored in MongoDB and the memo on Solana devnet.';
  }

  return {
    status,
    summary,
    recomputedHash,
    storedHash: event.hash,
    localMatch,
    mode: event.mode,
    chain,
    explorerUrl: event.mode === 'solana' && event.signature
      ? `https://explorer.solana.com/tx/${event.signature}?cluster=devnet`
      : null,
  };
}

export async function demoTamper(event) {
  if (event.eventType !== 'application_submitted') {
    throw httpError(400, 'The tamper demo only changes the loan amount on a submitted application.');
  }
  if (event.demo?.tampered) return event;
  const app = await Application.findById(event.applicationId || event.entityId);
  if (!app) throw httpError(404, 'Application not found');
  event.demo = { tampered: true, originalLoanAmount: app.loanAmount };
  app.loanAmount = round2(app.loanAmount + 500);
  await app.save();
  await event.save();
  return event;
}

export async function demoRestore(event) {
  if (!event.demo?.tampered) return event;
  const app = await Application.findById(event.applicationId || event.entityId);
  if (app && event.demo.originalLoanAmount != null) {
    app.loanAmount = event.demo.originalLoanAmount;
    await app.save();
  }
  event.demo = { tampered: false, originalLoanAmount: undefined };
  event.markModified('demo');
  await event.save();
  return event;
}

export async function reanchor(event) {
  if (event.mode === 'solana' && event.signature && !String(event.signature).startsWith('mock_')) {
    return event;
  }
  const chain = await anchor(event.memo);
  event.signature = chain.signature;
  event.mode = chain.mode;
  event.chainError = chain.chainError || '';
  await event.save();
  return event;
}

export async function solanaStatus() {
  const keypair = loadKeypair();
  const status = {
    mode: keypair ? 'devnet' : 'mock',
    configured: Boolean(keypair),
    rpc: rpcUrl(),
    address: keypair ? keypair.publicKey.toBase58() : null,
    balanceLamports: null,
    warning: keypair ? '' : 'SOLANA_SECRET_KEY is empty. Events are anchored locally and still verify.',
  };
  if (!keypair) return status;
  try {
    const connection = new Connection(rpcUrl(), 'confirmed');
    status.balanceLamports = await withTimeout(connection.getBalance(keypair.publicKey), 5000, 'balance timeout');
    if (status.balanceLamports < 5000) {
      status.mode = 'mock';
      status.warning = 'The devnet wallet has too little SOL, so new events stay local until you airdrop.';
    }
  } catch (error) {
    status.mode = 'mock';
    status.warning = error.message;
  }
  return status;
}
