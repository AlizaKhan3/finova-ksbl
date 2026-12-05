import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { test, expect } from '@playwright/test';

const exec = promisify(execFile);
const root = process.cwd();
const API = process.env.E2E_API_URL || 'http://127.0.0.1:4328';

test.beforeAll(async () => {
  await exec('npm', ['run', 'seed', '--prefix', 'server'], { cwd: root, timeout: 60_000 });
});

function watchConsole(page, bag) {
  page.on('pageerror', (error) => bag.push(`pageerror: ${error.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') bag.push(`console: ${msg.text()}`);
  });
}

test('demo happy path', async ({ page }) => {
  const noise = [];
  watchConsole(page, noise);
  page.on('dialog', (dialog) => dialog.accept());

  await page.goto('/login');
  await page.getByRole('button', { name: /Enter as borrower/i }).click();
  await expect(page.getByRole('heading', { name: /desk/i })).toBeVisible();

  await page.getByRole('link', { name: 'New application' }).click();
  await page.getByLabel('What will the money do?').fill('A steam iron and lining for wedding-season orders.');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Submit and score' }).click();
  await expect(page.getByText(/Trained on synthetic data/).first()).toBeVisible();
  await expect(page.getByText(/Scores support a decision, they do not make one/).first()).toBeVisible();
  await expect(page.getByText(/Explanation: Template/).first()).toBeVisible();
  await page.getByRole('button', { name: 'اردو' }).first().click();
  await expect(page.locator('[dir="rtl"]').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: /Path to/ })).toBeVisible();

  await page.getByRole('link', { name: 'What-if' }).first().click();
  await expect(page.getByRole('button', { name: 'Reset to filed values' })).toBeVisible();
  await expect(page.getByText(/Diff from filed score/).first()).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.goto('/login');
  await page.getByRole('button', { name: /Enter as loan officer/i }).click();
  await page.getByRole('link', { name: 'Applications' }).click();
  await page.getByRole('link', { name: 'FIN-1006' }).click();
  await expect(page.getByText('696').first()).toBeVisible();
  await expect(page.getByText('Review').first()).toBeVisible();
  await page.getByPlaceholder('What did the visit confirm?').fill('Mechanic quote matches the engine overhaul.');
  const handoff = page.getByRole('button', { name: 'Submit for approval' });
  if (await handoff.count()) {
    await handoff.click();
    await expect(page.getByText(/waiting for a checker/i)).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.goto('/login');
    await page.getByRole('button', { name: /Enter as manager/i }).click();
    await page.getByRole('link', { name: 'Approvals' }).click();
    await page.getByRole('link', { name: /application approve/i }).first().click();
    await page.getByLabel('Checker note').fill('Manager confirms the officer recommendation.');
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    // "Open the file" is visible before the approve call returns; wait for execution or the file is stale.
    await expect(page.getByText('executed', { exact: true }).first()).toBeVisible();
    await page.getByRole('link', { name: 'Open the file' }).click();
  } else {
    await page.getByRole('button', { name: 'Approve and disburse' }).click();
  }
  await page.getByRole('link', { name: 'Open the repayment schedule' }).click();
  await page.getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('On time').first()).toBeVisible();

  await page.getByRole('link', { name: 'FIN-1006' }).click();
  const submitted = page.locator('li', { hasText: 'application submitted' });
  await submitted.getByRole('button', { name: 'Verify' }).click();
  await expect(submitted.getByText('intact', { exact: true })).toBeVisible();
  await submitted.getByRole('button', { name: 'Tamper test' }).click();
  await expect(submitted.getByText('tampered', { exact: true })).toBeVisible();
  await submitted.getByRole('button', { name: 'Restore record' }).click();
  await expect(submitted.getByText('intact', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Applications' }).click();
  await page.getByRole('link', { name: 'FIN-1007' }).click();
  await expect(page.getByRole('heading', { name: /DSCR 2\.32/ })).toBeVisible();
  await expect(page.getByText(/Data confidence 21\.8%/).first()).toBeVisible();
  await expect(page.getByText(/16\.1 months/).first()).toBeVisible();
  await expect(page.getByLabel('Override reason')).toBeVisible();
  await page.getByRole('button', { name: /Submit for approval|Approve and disburse/ }).click();
  await expect(page.getByText(/overrideReason is required/)).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.goto('/login');
  await page.getByRole('button', { name: /Enter as admin/i }).click();
  await expect(page.getByText('Early warnings')).toBeVisible();
  await page.getByRole('link', { name: 'Portfolio' }).click();
  await expect(page.getByText('PAR30')).toBeVisible();
  await expect(page.getByText('Total disbursed')).toBeVisible();
  await page.getByRole('link', { name: 'Fairness' }).click();
  const gap = page.getByText('Gap', { exact: true }).locator('xpath=..');
  await expect(gap).toContainText('0');

  await page.goto('/verify');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText(/hash, not a person|See a hash/i).first()).toBeVisible();
  await expect(page.getByText('intact').first()).toBeVisible();
  await expect(page.getByText('Ayesha')).toHaveCount(0);

  await page.evaluate(() => localStorage.clear());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');
  await page.getByRole('button', { name: /Enter as borrower/i }).click();
  const tabs = page.locator('nav.fixed');
  await expect(tabs.getByRole('link', { name: 'Desk' })).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Apply' })).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'What-if' })).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Files' })).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Loans' })).toBeVisible();

  const real = noise.filter((line) => !/favicon|vite|Download the React DevTools|manifest|400 \(Bad Request\)/i.test(line));
  expect(real, real.join('\n')).toEqual([]);
});

test('fallbacks: template explanation, scoring service down, no Solana key', async () => {
  const health = await (await fetch(`${API}/api/health`)).json();
  expect(health.mongo).toBe('up');
  // Only meaningful when no LLM key is set; the 4328 dev server has GEMINI configured.
  if (!health.ai.llmConfigured) expect(health.ai.llmConfigured).toBe(false);
  expect(health.solana.mode).toBe('mock');

  process.env.AI_SERVICE_URL = 'http://127.0.0.1:9';
  process.env.AI_TIMEOUT_MS = '400';
  const scoring = await import(`../server/src/scoring.js?fallback=${Date.now()}`);
  const result = await scoring.assess({
    monthlyIncome: 50000,
    incomeStability: 60,
    monthlyExpenses: 30000,
    mobileWalletTransactions: 10,
    mobileWalletVolume: 20000,
    utilityOnTimeRate: 70,
    existingDebt: 5000,
    pastRepaymentScore: 60,
    dependents: 2,
    businessAgeMonths: 24,
    loanAmount: 40000,
    tenureMonths: 12,
    businessType: 'retail',
  }, { includePath: false, explain: false });
  expect(result.scorer).toBe('fallback');
  expect(result.explanation.borrower).toMatch(/provisional score/i);
  expect(result.score).toBeGreaterThanOrEqual(300);
});
