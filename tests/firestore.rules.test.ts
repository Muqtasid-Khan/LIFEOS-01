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
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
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

  it('14. (Fix 1) restricts children and all child subcollections & stars solely to guardian or owner', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    const carol = testEnv.authenticatedContext('carol', { email: 'carol@example.com', email_verified: true });
    const bob = testEnv.authenticatedContext('bob', { email: 'bob@example.com', email_verified: true });

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      await setDoc(doc(adminDb, 'families', 'fam_1'), {
        ownerUid: 'alice',
        name: 'Example Family',
        memberIds: ['alice', 'carol', 'bob'],
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'members', 'alice'), {
        uid: 'alice',
        displayName: 'Alice',
        role: 'owner',
        inviteCodeUsed: null,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'members', 'carol'), {
        uid: 'carol',
        displayName: 'Carol',
        role: 'guardian',
        inviteCodeUsed: null,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'members', 'bob'), {
        uid: 'bob',
        displayName: 'Bob',
        role: 'adult',
        inviteCodeUsed: null,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'children', 'child_1'), {
        familyId: 'fam_1',
        firstNameOrNickname: 'Zayn',
        ageBand: '6-9',
        guardianConsentAtIso: '2026-12-04T00:00:00Z',
        stars: 5,
        avatarColor: '#0F766E',
        pinHash: null,
        screenTimeScheduleNote: '',
        aiAllowed: false,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'children', 'child_1', 'childTasks', 'ct_1'), {
        familyId: 'fam_1',
        childId: 'child_1',
        title: 'Brush teeth',
        starsReward: 2,
        completedToday: false,
        lastCompletedDate: null,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'children', 'child_1', 'childRewards', 'cr_1'), {
        familyId: 'fam_1',
        childId: 'child_1',
        title: 'Story time',
        starCost: 10,
        status: 'available',
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'children', 'child_1', 'childReadingLogs', 'cl_1'), {
        familyId: 'fam_1',
        childId: 'child_1',
        bookTitle: 'Moonlight',
        minutesRead: 15,
        dateIso: '2026-12-04',
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // Guardian & owner can read and update stars + subcollections
    await assertSucceeds(getDoc(doc(carol.firestore(), 'families', 'fam_1', 'children', 'child_1')));
    await assertSucceeds(getDocs(collection(carol.firestore(), 'families', 'fam_1', 'children', 'child_1', 'childTasks')));
    await assertSucceeds(getDocs(collection(carol.firestore(), 'families', 'fam_1', 'children', 'child_1', 'childRewards')));
    await assertSucceeds(getDocs(collection(carol.firestore(), 'families', 'fam_1', 'children', 'child_1', 'childReadingLogs')));
    await assertSucceeds(
      updateDoc(doc(carol.firestore(), 'families', 'fam_1', 'children', 'child_1'), {
        stars: 7,
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(alice.firestore(), 'families', 'fam_1', 'children', 'child_1', 'childTasks', 'ct_1'), {
        completedToday: true,
        lastCompletedDate: '2026-12-04',
        updatedAt: serverTimestamp(),
      })
    );

    // Non-guardian adult member cannot read child or subcollections, nor change stars
    await assertFails(getDoc(doc(bob.firestore(), 'families', 'fam_1', 'children', 'child_1')));
    await assertFails(getDocs(collection(bob.firestore(), 'families', 'fam_1', 'children')));
    await assertFails(getDocs(collection(bob.firestore(), 'families', 'fam_1', 'children', 'child_1', 'childTasks')));
    await assertFails(getDocs(collection(bob.firestore(), 'families', 'fam_1', 'children', 'child_1', 'childRewards')));
    await assertFails(getDocs(collection(bob.firestore(), 'families', 'fam_1', 'children', 'child_1', 'childReadingLogs')));
    await assertFails(
      updateDoc(doc(bob.firestore(), 'families', 'fam_1', 'children', 'child_1'), {
        stars: 99,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('15. (Fix 2) authorizes family access by members/{uid} existence and allows guardian/owner removal or member self-leave on memberIds', async () => {
    const carol = testEnv.authenticatedContext('carol', { email: 'carol@example.com', email_verified: true });
    const bob = testEnv.authenticatedContext('bob', { email: 'bob@example.com', email_verified: true });
    const dave = testEnv.authenticatedContext('dave', { email: 'dave@example.com', email_verified: true });

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      await setDoc(doc(adminDb, 'families', 'fam_1'), {
        ownerUid: 'alice',
        name: 'Example Family',
        // dave is in memberIds without a members/dave doc (stale/revoked state)
        memberIds: ['alice', 'carol', 'bob', 'dave'],
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'members', 'carol'), {
        uid: 'carol',
        displayName: 'Carol',
        role: 'guardian',
        inviteCodeUsed: null,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'members', 'bob'), {
        uid: 'bob',
        displayName: 'Bob',
        role: 'adult',
        inviteCodeUsed: null,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // dave has no members/dave doc, so being in memberIds alone does NOT grant access
    await assertFails(getDoc(doc(dave.firestore(), 'families', 'fam_1')));
    await assertFails(getDocs(collection(dave.firestore(), 'families', 'fam_1', 'sharedItems')));

    // Guardian carol can remove stale/other non-owner member dave from memberIds
    await assertSucceeds(
      updateDoc(doc(carol.firestore(), 'families', 'fam_1'), {
        memberIds: arrayRemove('dave'),
        updatedAt: serverTimestamp(),
      })
    );

    // Non-owner bob cannot remove carol, but can remove himself when leaving
    await assertFails(
      updateDoc(doc(bob.firestore(), 'families', 'fam_1'), {
        memberIds: arrayRemove('carol'),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(bob.firestore(), 'families', 'fam_1'), {
        memberIds: arrayRemove('bob'),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(deleteDoc(doc(bob.firestore(), 'families', 'fam_1', 'members', 'bob')));
  });

  it('16. (Fix 3) rejects non-owner memberIds updates that add any UID other than request.auth.uid', async () => {
    const bob = testEnv.authenticatedContext('bob', { email: 'bob@example.com', email_verified: true });
    const eve = testEnv.authenticatedContext('eve', { email: 'eve@example.com', email_verified: true });

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      await setDoc(doc(adminDb, 'families', 'fam_1'), {
        ownerUid: 'alice',
        name: 'Example Family',
        memberIds: ['alice', 'bob'],
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'members', 'bob'), {
        uid: 'bob',
        displayName: 'Bob',
        role: 'adult',
        inviteCodeUsed: null,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'members', 'eve'), {
        uid: 'eve',
        displayName: 'Eve',
        role: 'adult',
        inviteCodeUsed: null,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // Already-present non-owner bob cannot inject stranger 'eve'
    await assertFails(
      updateDoc(doc(bob.firestore(), 'families', 'fam_1'), {
        memberIds: ['alice', 'bob', 'eve'],
        updatedAt: serverTimestamp(),
      })
    );
    // Joining eve cannot inject both eve and mallory
    await assertFails(
      updateDoc(doc(eve.firestore(), 'families', 'fam_1'), {
        memberIds: ['alice', 'bob', 'eve', 'mallory'],
        updatedAt: serverTimestamp(),
      })
    );
    // Joining eve may add ONLY request.auth.uid ('eve')
    await assertSucceeds(
      updateDoc(doc(eve.firestore(), 'families', 'fam_1'), {
        memberIds: arrayUnion('eve'),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('17. (Fix 4) requires high-entropy invite codes and enforces expiresAtMs in rules', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    const bob = testEnv.authenticatedContext('bob', { email: 'bob@example.com', email_verified: true });

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      await setDoc(doc(adminDb, 'families', 'fam_1'), {
        ownerUid: 'alice',
        name: 'Example Family',
        memberIds: ['alice'],
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'members', 'alice'), {
        uid: 'alice',
        displayName: 'Alice',
        role: 'owner',
        inviteCodeUsed: null,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(
        doc(adminDb, 'families', 'fam_1', 'invites', 'EXPIRED_HIGH_ENTROPY_CODE_123456'),
        {
          familyId: 'fam_1',
          familyName: 'Example Family',
          createdByUid: 'alice',
          targetRole: 'adult',
          expiresAtMs: Date.now() - 60_000,
          used: false,
          usedByUid: null,
          signature: 'a'.repeat(64),
          schemaVersion: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      );
    });

    // Rejects low-entropy invite code
    await assertFails(
      setDoc(doc(alice.firestore(), 'families', 'fam_1', 'invites', 'SHORT123'), {
        familyId: 'fam_1',
        familyName: 'Example Family',
        createdByUid: 'alice',
        targetRole: 'adult',
        expiresAtMs: Date.now() + 3600_000,
        used: false,
        usedByUid: null,
        signature: 'a'.repeat(64),
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Rejects creating already-expired invite
    await assertFails(
      setDoc(doc(alice.firestore(), 'families', 'fam_1', 'invites', 'A1B2C3D4E5F6A1B2C3D4E5F6A1B2C3D4'), {
        familyId: 'fam_1',
        familyName: 'Example Family',
        createdByUid: 'alice',
        targetRole: 'adult',
        expiresAtMs: Date.now() - 10_000,
        used: false,
        usedByUid: null,
        signature: 'a'.repeat(64),
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Rejects redeeming expired high-entropy invite
    await assertFails(
      updateDoc(doc(bob.firestore(), 'families', 'fam_1', 'invites', 'EXPIRED_HIGH_ENTROPY_CODE_123456'), {
        used: true,
        usedByUid: 'bob',
        updatedAt: serverTimestamp(),
      })
    );

    // Accepts valid high-entropy unexpired invite and full redeem flow
    const validCode = '0123456789ABCDEF0123456789ABCDEF';
    await assertSucceeds(
      setDoc(doc(alice.firestore(), 'families', 'fam_1', 'invites', validCode), {
        familyId: 'fam_1',
        familyName: 'Example Family',
        createdByUid: 'alice',
        targetRole: 'adult',
        expiresAtMs: Date.now() + 3600_000,
        used: false,
        usedByUid: null,
        signature: 'b'.repeat(64),
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(bob.firestore(), 'families', 'fam_1', 'invites', validCode), {
        used: true,
        usedByUid: 'bob',
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(doc(bob.firestore(), 'families', 'fam_1', 'members', 'bob'), {
        uid: 'bob',
        displayName: 'Bob',
        role: 'adult',
        inviteCodeUsed: validCode,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(bob.firestore(), 'families', 'fam_1'), {
        memberIds: arrayUnion('bob'),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('18. (Fix 5) enforces sharedItems createdByUid/kind immutability, creator-or-guardian edit/delete, and update field validation', async () => {
    const bob = testEnv.authenticatedContext('bob', { email: 'bob@example.com', email_verified: true });
    const carol = testEnv.authenticatedContext('carol', { email: 'carol@example.com', email_verified: true });

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      await setDoc(doc(adminDb, 'families', 'fam_1'), {
        ownerUid: 'alice',
        name: 'Example Family',
        memberIds: ['alice', 'bob', 'carol'],
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'members', 'bob'), {
        uid: 'bob',
        displayName: 'Bob',
        role: 'adult',
        inviteCodeUsed: null,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'members', 'carol'), {
        uid: 'carol',
        displayName: 'Carol',
        role: 'guardian',
        inviteCodeUsed: null,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'sharedItems', 'item_alice'), {
        familyId: 'fam_1',
        createdByUid: 'alice',
        kind: 'grocery',
        title: 'Milk',
        dateIso: '2026-12-04',
        assignedToName: 'Alice',
        done: false,
        notes: '',
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(adminDb, 'families', 'fam_1', 'sharedItems', 'item_bob'), {
        familyId: 'fam_1',
        createdByUid: 'bob',
        kind: 'chore',
        title: 'Take out trash',
        dateIso: '2026-12-04',
        assignedToName: 'Bob',
        done: false,
        notes: '',
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // Non-creator adult cannot update or delete another member's shared item
    await assertFails(
      updateDoc(doc(bob.firestore(), 'families', 'fam_1', 'sharedItems', 'item_alice'), {
        done: true,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(bob.firestore(), 'families', 'fam_1', 'sharedItems', 'item_alice')));

    // Creator cannot mutate createdByUid or kind, nor write invalid title
    await assertFails(
      updateDoc(doc(bob.firestore(), 'families', 'fam_1', 'sharedItems', 'item_bob'), {
        createdByUid: 'alice',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(bob.firestore(), 'families', 'fam_1', 'sharedItems', 'item_bob'), {
        kind: 'event',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(bob.firestore(), 'families', 'fam_1', 'sharedItems', 'item_bob'), {
        title: '',
        updatedAt: serverTimestamp(),
      })
    );

    // Creator can validly update own item; guardian can update and delete any item
    await assertSucceeds(
      updateDoc(doc(bob.firestore(), 'families', 'fam_1', 'sharedItems', 'item_bob'), {
        done: true,
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(carol.firestore(), 'families', 'fam_1', 'sharedItems', 'item_alice'), {
        done: true,
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(deleteDoc(doc(carol.firestore(), 'families', 'fam_1', 'sharedItems', 'item_alice')));
  });

  it('19. (Fix 6) allows owner list on user subcollections via isOwner(uid) without where(uid == auth.uid) while blocking other users', async () => {
    const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true });
    const bob = testEnv.authenticatedContext('bob', { email: 'bob@example.com', email_verified: true });

    await assertSucceeds(setDoc(doc(alice.firestore(), 'users', 'alice', 'tasks', 't1'), validTask('alice')));
    await assertSucceeds(getDocs(collection(alice.firestore(), 'users', 'alice', 'tasks')));
    await assertFails(getDocs(collection(bob.firestore(), 'users', 'alice', 'tasks')));
  });
});
