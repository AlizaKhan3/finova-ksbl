import './env.js';
import { app } from './app.js';
import { connectDb } from './db.js';
import { seed } from './seed.js';
import { waitForAi } from './scoring.js';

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
