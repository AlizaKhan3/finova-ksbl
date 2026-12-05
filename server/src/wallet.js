import crypto from 'crypto';
import { httpError } from './http.js';
import { recordAudit, walletLinkedPayload } from './audit.js';
import { assess } from './scoring.js';
import { creditView } from './creditView.js';
import { aiPayload, assertEditable, defaultEvidence, pushEvidenceHistory } from './workflow.js';
import { asInt, round2 } from './money.js';

export const WALLET_PROVIDERS = [
  ['jazzcash', 'JazzCash'],
  ['easypaisa', 'Easypaisa'],
  ['sadapay', 'SadaPay'],
  ['nayapay', 'NayaPay'],
];

const PROVIDER_IDS = new Set(WALLET_PROVIDERS.map(([id]) => id));
const LABEL = 'Simulated wallet link (demo)';

const attempts = new Map();

export function rateLimitWallet(userId) {
  const limit = Number(process.env.WALLET_LINK_LIMIT || 8);
  const windowMs = Number(process.env.WALLET_LINK_WINDOW_MS || 10 * 60 * 1000);
  const now = Date.now();
  const key = String(userId || 'anonymous');
  const recent = (attempts.get(key) || []).filter((at) => now - at < windowMs);
  if (recent.length >= limit) {
    throw httpError(429, 'Too many wallet link attempts. Wait a few minutes and try again.');
  }
  recent.push(now);
  attempts.set(key, recent);
}

function normaliseNumber(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!/^03\d{9}$/.test(digits)) {
    throw httpError(400, 'walletNumber must be an 11-digit mobile number starting with 03.');
  }
  return digits;
}

function walletHmac(digits) {
  const secret = process.env.BLOCKLIST_HMAC_SECRET || 'finova-demo-blocklist';
  return crypto.createHmac('sha256', secret).update(digits).digest('hex');
}

/** Deterministic 90-day summary. Nothing calls a real wallet. */
export const WalletProvider = {
  fetchSummary(walletNumber) {
    const hash = crypto.createHash('sha256').update(String(walletNumber)).digest();
    const monthlyTransactionCount = 6 + (hash[0] % 55);
    const monthlyVolume = 8000 + (hash.readUInt32BE(1) % 220000);
    const inflowShare = 0.42 + (hash[6] % 25) / 100;
    const averageInflow = Math.round(monthlyVolume * inflowShare);
    const averageOutflow = Math.max(0, monthlyVolume - averageInflow);
    const regularity = Math.round((40 + (hash[8] / 255) * 55) * 10) / 10;
    return {
      windowDays: 90,
      monthlyTransactionCount,
      monthlyVolume,
      averageInflow,
      averageOutflow,
      regularity,
      label: LABEL,
    };
  },
};

export async function linkWallet(app, user, body) {
  assertEditable(app, 'The wallet on this file');
  rateLimitWallet(user.id);
  const provider = String(body.provider || '').trim().toLowerCase();
  if (!PROVIDER_IDS.has(provider)) {
    throw httpError(400, 'provider must be JazzCash, Easypaisa, SadaPay, or NayaPay.');
  }
  if (app.walletLink?.hmac) {
    throw httpError(409, 'A simulated wallet is already linked on this file. The earlier link is kept.');
  }
  const digits = normaliseNumber(body.walletNumber);
  const summary = WalletProvider.fetchSummary(digits);
  const hmac = walletHmac(digits);
  const masked = `••••${digits.slice(-4)}`;
  const linkedAt = new Date();
  const evidence = defaultEvidence(app.evidence || {});
  const stamp = {
    status: 'verified',
    source: 'mobile_wallet',
    note: LABEL,
    verifiedAt: linkedAt.toISOString(),
    officerId: String(user.id),
  };
  evidence.mobileWalletTransactions = { ...stamp };
  evidence.mobileWalletVolume = { ...stamp };
  pushEvidenceHistory(app, 'mobileWalletTransactions', { ...stamp });
  pushEvidenceHistory(app, 'mobileWalletVolume', { ...stamp });
  // Keep the figures the borrower declared, so the submission event still verifies after the link.
  const declared = {
    mobileWalletTransactions: app.mobileWalletTransactions,
    mobileWalletVolume: app.mobileWalletVolume,
  };
  app.mobileWalletTransactions = asInt(summary.monthlyTransactionCount);
  app.mobileWalletVolume = round2(summary.monthlyVolume);
  app.evidence = evidence;
  app.walletLink = {
    provider,
    masked,
    hmac,
    linkedAt: linkedAt.toISOString(),
    label: LABEL,
    summary,
    declared,
  };
  app.markModified('evidence');
  app.markModified('walletLink');
  await app.save();
  await recordAudit({
    eventType: 'wallet_linked',
    entityType: 'application',
    entityId: app.id,
    applicationId: app.id,
    payload: walletLinkedPayload(app),
    actorId: user.id,
    createdAt: linkedAt,
  });
  const assessment = await assess(aiPayload(app));
  app.ai = {
    ...assessment,
    ...creditView(app, assessment.affordability),
    applicationScore: app.ai?.applicationScore ?? app.ai?.score ?? assessment.score,
    assessedAt: new Date(),
  };
  app.markModified('ai');
  await app.save();
  return app;
}
