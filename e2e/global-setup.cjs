// Reseeds the demo data once per run (skip with E2E_SKIP_SEED=1).
// CommonJS on purpose: an .mjs globalSetup hangs Playwright 1.49 in this repo.
const { execFileSync } = require('node:child_process');
const path = require('node:path');

module.exports = async function globalSetup() {
  if (process.env.E2E_SKIP_SEED) return;
  execFileSync('npm', ['run', 'seed', '--prefix', 'server'], { cwd: path.join(__dirname, '..'), timeout: 180000, stdio: 'ignore' });
};
