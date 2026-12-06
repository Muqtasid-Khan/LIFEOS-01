/**
 * Example schemaVersion migration script with dry-run support.
 * Run: npx tsx scripts/migrations/migrate_schema_example.ts --dry-run
 */
import 'dotenv/config';
import { getFirestore } from 'firebase-admin/firestore';
import { getAdminApp } from '../../server/firebaseAdmin.ts';

async function runMigration(dryRun: boolean): Promise<void> {
  const app = await getAdminApp();
  if (!app) {
    console.error('Firebase Admin credentials not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON.');
    process.exit(1);
  }
  const db = getFirestore(app);
  const snap = await db.collection('tasks').where('schemaVersion', '<', 2).limit(200).get();
  console.log(`Found ${snap.size} candidate task docs (dryRun=${dryRun}).`);

  if (dryRun || snap.empty) return;

  const batch = db.batch();
  snap.docs.forEach((docSnap) => {
    batch.update(docSnap.ref, { schemaVersion: 2 });
  });
  await batch.commit();
  console.log(`Migrated ${snap.size} docs.`);
}

const isDryRun = !process.argv.includes('--execute');
void runMigration(isDryRun);
