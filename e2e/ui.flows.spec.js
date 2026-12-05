// UI flows. Selectors are role/label/text only — the client is being restyled.
import { test, expect } from '@playwright/test';
import { watchConsole, IGNORED_CONSOLE, tokenFor, loadTokens } from './helpers.js';

test.beforeAll(async () => { await loadTokens(); });

const real = (bag) => bag.filter((line) => !IGNORED_CONSOLE.test(line));

async function noHorizontalScroll(page) {
  const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(scroll, `scrollWidth ${scroll} > clientWidth ${client}`).toBeLessThanOrEqual(client + 1);
}

/** Skip the login form and the sign-in limiter: drop the cached token into localStorage. */
async function signInAs(page, role) {
  await page.goto('/');
  await page.evaluate((token) => localStorage.setItem('finova_token', token), tokenFor(role));
}

test('landing loads with a heading and a way to sign in', async ({ page }) => {
  const bag = [];
  watchConsole(page, bag);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: /sign in|log in|try the demo|enter/i }).first()).toBeVisible();
  expect(real(bag), real(bag).join('\n')).toEqual([]);
});

for (const [button, role] of [['Enter as borrower', 'borrower'], ['Enter as loan officer', 'officer'], ['Enter as manager', 'manager'], ['Enter as admin', 'admin']]) {
  test(`login via "${button}" lands on a desk heading`, async ({ page }) => {
    const bag = [];
    watchConsole(page, bag);
    await page.goto('/login');
    await page.getByRole('button', { name: new RegExp(button, 'i') }).click();
    await expect(page.getByRole('heading', { name: /desk/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' }).first()).toBeVisible();
    expect(real(bag), `${role}: ${real(bag).join('\n')}`).toEqual([]);
  });
}

test('wrong password shows an error and stays on login', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill('officer@finova.pk');
  await page.getByLabel('Password', { exact: true }).fill('definitely-wrong');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText(/incorrect/i).first()).toBeVisible();
  await expect(page).toHaveURL(/login/);
});

test('protected route without a session redirects to login', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/applications');
  await expect(page).toHaveURL(/login|\/$/);
});

test('borrower can submit an application and see a score', async ({ page }) => {
  const bag = [];
  watchConsole(page, bag);
  await signInAs(page, 'borrower');
  await page.goto('/desk');
  await page.getByRole('link', { name: 'New application' }).first().click();
  await page.getByLabel('What will the money do?').fill('Fabric stock for the Eid rush, about forty suits.');
  await page.getByRole('checkbox').first().check();
  await page.getByRole('button', { name: 'Submit and score' }).click();
  await expect(page).toHaveURL(/\/applications\/[a-f0-9]{24}/, { timeout: 60_000 });
  await expect(page.getByText(/Scores support a decision, they do not make one/).first()).toBeVisible();
  await expect(page.getByText(/FIN-\d{4}/).first()).toBeVisible();
  expect(real(bag).filter((l) => !/400 \(Bad Request\)/.test(l)), real(bag).join('\n')).toEqual([]);
});

test('apply form blocks submit without consent', async ({ page }) => {
  await signInAs(page, 'borrower');
  await page.goto('/apply');
  await page.getByLabel('What will the money do?').fill('Fabric stock for the Eid rush.');
  const submit = page.getByRole('button', { name: 'Submit and score' });
  if (await submit.isEnabled()) {
    await submit.click();
    await expect(page).toHaveURL(/apply/);
  } else {
    await expect(submit).toBeDisabled();
  }
});

test('what-if page loads for borrower', async ({ page }) => {
  const bag = [];
  watchConsole(page, bag);
  await signInAs(page, 'borrower');
  await page.goto('/desk');
  await page.getByRole('link', { name: 'What-if' }).first().click();
  await expect(page.getByText(/score/i).first()).toBeVisible();
  expect(real(bag), real(bag).join('\n')).toEqual([]);
});

test('public /verify page: valid ref shows intact, no names', async ({ page }) => {
  const bag = [];
  watchConsole(page, bag);
  await page.goto('/verify');
  await expect(page.getByRole('heading', { name: /See a hash, not a person/i })).toBeVisible();
  await page.getByLabel('Reference or signature').fill('FIN-1002');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText(/matches the anchor|intact/i).first()).toBeVisible();
  await expect(page.getByText('Ayesha')).toHaveCount(0);
  expect(real(bag), real(bag).join('\n')).toEqual([]);
});

test('public /verify page: unknown ref shows the no-match message', async ({ page }) => {
  await page.goto('/verify');
  await page.getByLabel('Reference or signature').fill('FIN-99999');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText(/No anchored event matches/i)).toBeVisible();
});

test('public /verify page: short query shows the validation message', async ({ page }) => {
  await page.goto('/verify');
  await page.getByLabel('Reference or signature').fill('ab');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText(/Paste a reference like FIN-1002/i)).toBeVisible();
});

const staffPages = {
  officer: ['/desk', '/applications', '/approvals', '/loans'],
  admin: ['/desk', '/portfolio', '/fairness', '/audit', '/admin/security'],
  borrower: ['/desk', '/apply', '/what-if', '/loans'],
};
for (const [role, paths] of Object.entries(staffPages)) {
  test(`no console errors on main ${role} pages`, async ({ page }) => {
    const bag = [];
    watchConsole(page, bag);
    await signInAs(page, role);
    for (const path of paths) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('heading').first()).toBeVisible();
    }
    expect(real(bag), real(bag).join('\n')).toEqual([]);
  });
}

test.describe('mobile 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('landing renders without horizontal scroll', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await noHorizontalScroll(page);
  });

  test('login renders without horizontal scroll and demo buttons are visible', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /Enter as borrower/i })).toBeVisible();
    await noHorizontalScroll(page);
  });

  test('borrower desk renders without horizontal scroll', async ({ page }) => {
    await signInAs(page, 'borrower');
    await page.goto('/desk');
    await expect(page.getByRole('heading', { name: /desk/i }).first()).toBeVisible();
    await noHorizontalScroll(page);
  });
});
