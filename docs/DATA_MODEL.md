# LIFEOS Data Model (Cloud Firestore)

All documents carry `schemaVersion: 1`, server-enforced `createdAt`, and `updatedAt`. Every personal document enforces `uid == request.auth.uid`.

## User-Scoped Collections (`/users/{uid}`)
- `users/{uid}` — Profile, locale (`en`/`ur`), country, IANA `timeZone`, `dateFormat`, `weekStart`, `clock`, `currency`, `units`, `numeralSystem`, `roles[]`, `responsibilities[]`, `focusAreas[]`, onboarding state.
- `users/{uid}/settings/{doc}` — `modules`, `dashboardLayout`, `appearance`, `notifications`, `spiritual`, `ai`, `securityPin`.
- Core Productivity: `tasks`, `calendars`, `events`, `goals`, `habits`, `habitLogs`, `notes`, `notifications`.
- Role Modules: `semesters`, `subjects`, `timetableSlots`, `assignments`, `exams`, `attendanceLogs`, `grades`, `researchProjects`, `studySessions`, `workProjects`, `meetings`, `skills`, `chores`, `groceries`, `meals`, `wageJobs`.
- Spiritual (strictly optional): `prayerLogs`, `spiritualPractices`.
- Finance (strictly owner-only): `financeTransactions`, `financeBudgets`, `financeSavings`, `financeBills`, `financeAssets`.
- AI Undo History: `aiPlans` (batch records of applied task/event IDs for 1-click undo).

## Family Collections (`/families/{familyId}`)
- `families/{familyId}` — Group name, `ownerUid`, `memberUids[]`, `guardianUids[]`.
- `families/{familyId}/members/{memberUid}` — `uid`, `displayName`, `role` (`owner`/`guardian`/`adult`/`teen`).
- `families/{familyId}/invites/{inviteId}` — Single-use expiring HMAC-signed invites (`code`, `signature`, `expiresAtMs`, `usedByUid`).
- `families/{familyId}/children/{childId}` — Guardian-consented child profiles (`ageBand`, `starsBalance`, `guardianConsented`, `aiAllowed: false`, `pinHash`).
- `families/{familyId}/childTasks`, `childRewards`, `childReadingLogs`, `sharedItems`.
