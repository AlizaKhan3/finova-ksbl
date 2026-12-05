import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const API = process.env.E2E_API_URL || 'http://127.0.0.1:4328';

export const ACCOUNTS = {
  borrower: ['borrower@finova.pk', 'Borrower@123'],
  officer: ['officer@finova.pk', 'Officer@123'],
  manager: ['manager@finova.pk', 'Manager@123'],
  admin: ['admin@finova.pk', 'Admin@123'],
};

// One JWT per role, cached on disk so worker restarts don't trip the sign-in
// limiter (20 logins / minute / IP). Cached tokens are re-validated with /me
// because a reseed recreates the users.
const CACHE = path.join(os.tmpdir(), `finova-e2e-tokens-${API.replace(/\W/g, '_')}.json`);
let cache;

async function login(role) {
  const [email, password] = ACCOUNTS[role];
  const res = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const data = await res.json();
  if (!res.ok) throw new Error(`login ${role} failed: ${res.status} ${data.error}`);
  return { token: data.token, id: data.user?.id || data.user?._id };
}

async function valid(entry) {
  if (!entry?.token) return false;
  const res = await fetch(`${API}/api/auth/me`, { headers: { Authorization: `Bearer ${entry.token}` } });
  if (!res.ok) return false;
  const { user } = await res.json();
  return String(user?.id || user?._id) === String(entry.id);
}

export async function loadTokens() {
  if (cache) return cache;
  let disk = {};
  try { disk = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch { /* first run */ }
  const out = {};
  for (const role of Object.keys(ACCOUNTS)) out[role] = (await valid(disk[role])) ? disk[role] : await login(role);
  fs.writeFileSync(CACHE, JSON.stringify(out));
  cache = out;
  return cache;
}

export function tokens() {
  if (!cache) throw new Error('call loadTokens() in beforeAll first');
  return cache;
}
export const tokenFor = (role) => tokens()[role].token;

/** JSON call against the API. Returns { status, data }. */
export async function call(request, method, url, { token, role, body, multipart, headers = {} } = {}) {
  const auth = token ?? (role ? tokenFor(role) : null);
  const res = await request.fetch(`${API}${url}`, {
    method,
    headers: { ...(auth ? { Authorization: `Bearer ${auth}` } : {}), ...headers },
    ...(multipart ? { multipart } : body !== undefined ? { data: body } : {}),
    failOnStatusCode: false,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status(), data };
}

export function baseApplication(overrides = {}) {
  return {
    phone: '0300-1112233',
    city: 'Karachi',
    businessType: 'tailoring',
    businessAgeMonths: 24,
    monthlyIncome: 60000,
    incomeStability: 70,
    monthlyExpenses: 30000,
    mobileWalletTransactions: 10,
    mobileWalletVolume: 20000,
    utilityOnTimeRate: 80,
    existingDebt: 0,
    pastRepaymentScore: 70,
    dependents: 1,
    loanAmount: 20000,
    tenureMonths: 12,
    purpose: 'A second machine for the shop.',
    consentAt: new Date().toISOString(),
    ...overrides,
  };
}

export async function submit(request, overrides = {}, role = 'borrower') {
  return call(request, 'POST', '/api/applications', { role, body: baseApplication(overrides) });
}

export async function appByRef(request, reference) {
  const { data } = await call(request, 'GET', `/api/applications?q=${reference}`, { role: 'officer' });
  const app = data.applications.find((row) => row.reference === reference);
  if (!app) throw new Error(`${reference} not found — is the seed loaded?`);
  return app;
}

export async function appDetail(request, id, role = 'officer') {
  return (await call(request, 'GET', `/api/applications/${id}`, { role })).data;
}

export function watchConsole(page, bag) {
  page.on('pageerror', (error) => bag.push(`pageerror: ${error.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') bag.push(`console: ${msg.text()}`);
  });
}

export const IGNORED_CONSOLE = /favicon|vite|Download the React DevTools|manifest/i;
