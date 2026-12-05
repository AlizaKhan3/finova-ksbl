import '../src/env.js';
import { pathToFileURL } from 'url';
import { connectDb, disconnectDb } from '../src/db.js';
import { Application, AuditEvent } from '../src/models.js';
import { demoRestore, demoTamper, verifyAudit } from '../src/audit.js';

const reference = (process.argv[2] || 'FIN-1006').toUpperCase();
const restore = process.argv.includes('--restore');

await connectDb({ allowMemory: false });
const app = await Application.findOne({ reference });
if (!app) {
  console.error(`No application ${reference}. Run npm run seed first.`);
  process.exit(1);
}
const event = await AuditEvent.findOne({ applicationId: app.id, eventType: 'application_submitted' });
if (!event) {
  console.error('No submitted anchor on that file.');
  process.exit(1);
}
if (restore) await demoRestore(event);
else await demoTamper(event);
const result = await verifyAudit(await AuditEvent.findById(event.id));
console.log(`${reference} ${result.status}`);
console.log(result.summary);
console.log(`Stored hash     ${result.storedHash}`);
console.log(`Recomputed hash ${result.recomputedHash}`);
console.log(`Public check    /verify?q=${reference}`);
await disconnectDb();

if (import.meta.url !== pathToFileURL(process.argv[1] || '').href) {
  // imported, nothing else to do
}
