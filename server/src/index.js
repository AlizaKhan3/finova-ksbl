import './env.js';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { connectDb } from './db.js';
import { seed } from './seed.js';
import { waitForAi } from './scoring.js';
import { solanaStatus } from './audit.js';
import authRoutes from './routes/auth.js';
import applicationRoutes from './routes/applications.js';
import loanRoutes from './routes/loans.js';
import portfolioRoutes from './routes/portfolio.js';
import auditRoutes from './routes/audit.js';
import whatIfRoutes from './routes/whatif.js';
import fairnessRoutes from './routes/fairness.js';
import publicRoutes from './routes/public.js';
import warningRoutes from './routes/warnings.js';
import approvalRoutes, { securityRouter } from './routes/approvals.js';
import documentRoutes from './routes/documents.js';
import { flags } from './approvals.js';

const app = express();
const clientOrigin = (process.env.CLIENT_ORIGIN || '').split(',').map((item) => item.trim()).filter(Boolean);
app.use(cors({ origin: clientOrigin.length ? clientOrigin : true }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', async (_req, res) => {
  const aiUrl = process.env.AI_SERVICE_URL || 'http://127.0.0.1:4319';
  let ai = { ok: false };
  try {
    const response = await fetch(`${aiUrl}/health`, { signal: AbortSignal.timeout(1500) });
    ai = response.ok ? { ok: true, ...(await response.json()) } : { ok: false, status: response.status };
  } catch (error) {
    ai = { ok: false, error: error.message };
  }
  let solana = { mode: 'mock' };
  try {
    solana = await solanaStatus();
  } catch (error) {
    solana = { mode: 'mock', warning: error.message };
  }
  res.json({
    ok: mongoose.connection.readyState === 1,
    service: 'finova-api',
    mongo: mongoose.connection.readyState === 1 ? 'up' : 'down',
    ai,
    solana,
    flags: flags(),
  });
});

app.use('/api/public', publicRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/what-if', whatIfRoutes);
app.use('/api/fairness', fairnessRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/loans', loanRoutes);
app.use('/api/portfolio', portfolioRoutes);
app.use('/api/warnings', warningRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/approvals', approvalRoutes);
app.use('/api', documentRoutes);
app.use('/api/security-events', securityRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'No such API route.' });
});

app.use((error, _req, res, _next) => {
  if (error.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'file is larger than the 5 MB limit.' });
    return;
  }
  if (error.code === 11000) {
    res.status(409).json({ error: 'That record already exists.' });
    return;
  }
  const status = error.status || (error.name === 'CastError' ? 400 : 500);
  if (status >= 500) console.error(error);
  res.status(status).json({ error: error.message || 'Server error', ...(error.code ? { code: error.code } : {}) });
});

const port = Number(process.env.PORT || 4318);
const aiReady = await waitForAi();
if (!aiReady) console.warn('Scoring service is not up yet. Applications will use the points fallback until it is.');
await connectDb();
const seeded = await seed();
if (seeded.seeded) {
  console.log('Seeded demo desk. Sign in with borrower@finova.pk, officer@finova.pk, or admin@finova.pk');
}
app.listen(port, '0.0.0.0', () => {
  console.log(`FINOVA API listening on http://127.0.0.1:${port}`);
});
