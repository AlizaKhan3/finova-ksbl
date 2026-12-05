import '../src/env.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { connectDb, disconnectDb } from '../src/db.js';
import { solanaStatus } from '../src/audit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const aiEnvPath = path.resolve(__dirname, '../../ai-service/.env');
const aiEnv = fs.existsSync(aiEnvPath) ? dotenv.parse(fs.readFileSync(aiEnvPath)) : {};

function line(label, value) {
  console.log(`${label.padEnd(22)} ${value}`);
}

async function probeLlm() {
  const provider = (aiEnv.LLM_PROVIDER || process.env.LLM_PROVIDER || 'gemini').trim().toLowerCase();
  if (provider === 'openai' || provider === 'openai-compatible') {
    const key = aiEnv.OPENAI_API_KEY || '';
    if (!key) return 'template (OPENAI_API_KEY empty)';
    const base = (aiEnv.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const model = aiEnv.OPENAI_MODEL || 'gpt-4o-mini';
    const response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        max_tokens: 4,
        messages: [{ role: 'user', content: 'Reply with the single word ok' }],
      }),
      signal: AbortSignal.timeout(8000),
    });
    return response.ok ? `live (${provider})` : `template (provider HTTP ${response.status})`;
  }
  const key = aiEnv.GEMINI_API_KEY || '';
  if (!key) return 'template (GEMINI_API_KEY empty)';
  const model = aiEnv.GEMINI_MODEL || 'gemini-2.0-flash';
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with the single word ok' }] }] }),
      signal: AbortSignal.timeout(8000),
    },
  );
  return response.ok ? 'live (gemini)' : `template (provider HTTP ${response.status})`;
}

const mongo = await connectDb({ allowMemory: false }).catch((error) => ({ error: error.message }));
if (mongo.error) {
  line('Mongo', `down (${mongo.error})`);
} else {
  line('Mongo', `connected ${mongo.hosts?.join(', ') || ''} / ${mongo.database || ''}`);
}

const aiUrl = process.env.AI_SERVICE_URL || 'http://127.0.0.1:4319';
try {
  const response = await fetch(`${aiUrl}/health`, { signal: AbortSignal.timeout(2000) });
  const body = response.ok ? await response.json() : {};
  line('AI service', response.ok ? `reachable ${body.model || ''}`.trim() : `HTTP ${response.status}`);
} catch (error) {
  line('AI service', `down (${error.message})`);
}

try {
  line('LLM', await probeLlm());
} catch (error) {
  line('LLM', `template (${error.message})`);
}

try {
  const solana = await solanaStatus();
  const sol = solana.balanceLamports == null ? 'n/a' : `${(solana.balanceLamports / 1e9).toFixed(4)} SOL`;
  line('Solana', `${solana.mode} · balance ${sol}`);
  if (solana.address) {
    line('Wallet', solana.address);
    line('Explorer', `https://explorer.solana.com/address/${solana.address}?cluster=devnet`);
  }
  if (solana.warning) line('Solana note', solana.warning);
} catch (error) {
  line('Solana', `mock (${error.message})`);
}

if (!mongo.error) await disconnectDb();
process.exit(mongo.error ? 1 : 0);
