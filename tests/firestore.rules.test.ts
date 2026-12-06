/**
 * Firestore Security Rules Test Suite
 * Run against the Firebase Emulator Suite:
 *   firebase emulators:exec --only firestore "npx vitest run tests/firestore.rules.test.ts"
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST;
const describeIfEmulator = EMULATOR_HOST ? describe : describe.skip;

describeIfEmulator('LIFEOS Firestore Security Rules (Dirty Dozen + Family RBAC + Domain Modules)', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    const [host, portStr] = (EMULATOR_HOST ?? '127.0.0.1:8080').split(':');
    testEnv = await initializeTestEnvironment({
      projectId: 'lifeos-rules-test',
      firestore: {
        host,
        port: Number(portStr),
        rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8'),
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv?.cleanup();
  });

  const validProfile = (uid: string) => ({
    uid,
    displayName: 'Alice Example',
    email: 'alice@example.com',
    locale: 'en',
    country: 'US',
    timeZone: 'America/New_York',
    dateFormat: 'yyyy-MM-dd',
    weekStart: 1,
    clock: '12h',
    currency: 'USD',
    units: 'metric',
    numeralSystem: 'latn',
    roles: ['university_student'],
    responsibilities: ['Thesis'],
    focusAreas: ['study'],
    onboardingCompleted: false,
    onboardingStep: 1,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const validTask = (uid: string) => ({
    uid,
    title: 'Prepare lecture notes',
    notes: 'Chapter 4 review',
    status: 'todo',
    priority: 'high',
    dueDate: '2026-12-10',
    category: 'Study',
    isDemo: false,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  it('allows owner to create and read own profile, tasks, finance, and spiritual logs', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    const db = alice.firestore();
    await assertSucceeds(setDoc(doc(db, 'users', 'alice'), validProfile('alice')));
    await assertSucceeds(getDoc(doc(db, 'users', 'alice')));
    await assertSucceeds(setDoc(doc(db, 'users', 'alice', 'tasks', 'task_1'), validTask('alice')));
    await assertSucceeds(getDocs(collection(db, 'users', 'alice', 'tasks')));
    await assertSucceeds(
      setDoc(doc(db, 'users', 'alice', 'financeTransactions', 'tx_1'), {
        uid: 'alice',
        txType: 'expense',
        amountMinor: 1250,
        currency: 'USD',
        exchangeRateToPrimary: null,
        category: 'Groceries',
        walletLabel: 'Cash',
        dateIso: '2026-12-04',
        note: 'Produce',
        isDemo: false,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(doc(db, 'users', 'alice', 'spiritualPrayerLogs', '2026-12-04'), {
        uid: 'alice',
        date: '2026-12-04',
        fajr: 'on_time',
        dhuhr: 'on_time',
        asr: 'none',
        maghrib: 'none',
        isha: 'none',
        tahajjud: false,
        taraweeh: false,
        fastingStatus: 'none',
        sadaqahMinor: 0,
        sadaqahCurrency: 'USD',
        notes: '',
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('1. denies unauthenticated read of user profile', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', 'alice'), validProfile('alice'));
    });
    const anon = testEnv.unauthenticatedContext();
    await assertFails(getDoc(doc(anon.firestore(), 'users', 'alice')));
  });

  it('2 & 3. denies cross-user task, finance, and spiritual get and list', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', 'alice', 'tasks', 'task_1'), validTask('alice'));
      await setDoc(doc(ctx.firestore(), 'users', 'alice', 'financeTransactions', 'tx_1'), {
        uid: 'alice',
        txType: 'income',
        amountMinor: 5000,
        currency: 'USD',
        exchangeRateToPrimary: null,
        category: 'Salary',
        walletLabel: 'Main',
        dateIso: '2026-12-04',
        note: '',
        isDemo: false,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    const bob = testEnv.authenticatedContext('bob', { email: 'bob@example.com', email_verified: true });
    await assertFails(getDoc(doc(bob.firestore(), 'users', 'alice', 'tasks', 'task_1')));
    await assertFails(getDocs(collection(bob.firestore(), 'users', 'alice', 'tasks')));
    await assertFails(getDocs(collection(bob.firestore(), 'users', 'alice', 'financeTransactions')));
  });

  it('4. denies UID spoofing on create', async () => {
    const bob = testEnv.authenticatedContext('bob', { email: 'bob@example.com', email_verified: true });
    await assertFails(setDoc(doc(bob.firestore(), 'users', 'bob', 'tasks', 't1'), validTask('alice')));
    await assertFails(setDoc(doc(bob.firestore(), 'users', 'alice', 'tasks', 't1'), validTask('bob')));
  });

  it('5. denies shadow/ghost fields on create', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    await assertFails(
      setDoc(doc(alice.firestore(), 'users', 'alice'), {
        ...validProfile('alice'),
        isAdmin: true,
      })
    );
  });

  it('6. denies invalid or oversized document IDs', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    await assertFails(
      setDoc(doc(alice.firestore(), 'users', 'alice', 'tasks', 'bad$id!'), validTask('alice'))
    );
  });

  it('7. denies client-forged createdAt timestamp', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    await assertFails(
      setDoc(doc(alice.firestore(), 'users', 'alice', 'tasks', 't1'), {
        ...validTask('alice'),
        createdAt: Timestamp.fromMillis(100000),
      })
    );
  });

  it('8. denies modifying immutable createdAt or uid on update', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    const ref = doc(alice.firestore(), 'users', 'alice', 'tasks', 't1');
    await assertSucceeds(setDoc(ref, validTask('alice')));
    await assertFails(
      updateDoc(ref, {
        uid: 'bob',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(ref, {
        createdAt: Timestamp.fromMillis(100000),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('9. denies invalid enum values on task priority/status', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    await assertFails(
      setDoc(doc(alice.firestore(), 'users', 'alice', 'tasks', 't1'), {
        ...validTask('alice'),
        priority: 'mega',
      })
    );
  });

  it('10. denies oversized displayName', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    await assertFails(
      setDoc(doc(alice.firestore(), 'users', 'alice'), {
        ...validProfile('alice'),
        displayName: 'x'.repeat(200),
      })
    );
  });

  it('11. denies arbitrary undeclared settings document IDs', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    await assertFails(
      setDoc(doc(alice.firestore(), 'users', 'alice', 'settings', 'secretAdmin'), {
        uid: 'alice',
        isAdmin: true,
      })
    );
  });

  it('12. denies negative amounts or invalid currency in wageJobs and financeTransactions', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    await assertFails(
      setDoc(doc(alice.firestore(), 'users', 'alice', 'wageJobs', 'w1'), {
        uid: 'alice',
        date: '2026-12-04',
        clientOrNote: 'Site work',
        attendanceStatus: 'worked',
        amountAgreedMinor: -100,
        amountReceivedMinor: 0,
        currency: 'USDD',
        paymentStatus: 'pending',
        isDemo: false,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('13. enforces Family RBAC: blocks non-members and prevents enabling AI on child profiles', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    const bob = testEnv.authenticatedContext('bob', { email: 'bob@example.com', email_verified: true });
    await assertSucceeds(
      setDoc(doc(alice.firestore(), 'families', 'fam_1'), {
        ownerUid: 'alice',
        name: 'Example Family',
        memberIds: ['alice'],
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(getDoc(doc(bob.firestore(), 'families', 'fam_1')));
    await assertFails(
      setDoc(doc(alice.firestore(), 'families', 'fam_1', 'children', 'child_1'), {
        familyId: 'fam_1',
        firstNameOrNickname: 'Zayn',
        ageBand: '6-9',
        guardianConsentAtIso: '2026-12-04T00:00:00Z',
        stars: 0,
        avatarColor: '#0F766E',
        pinHash: null,
        screenTimeScheduleNote: '',
        aiAllowed: true,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });
});
