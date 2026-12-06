# LIFEOS — "Your Life, Organized." — MASTER BUILD SPECIFICATION

You are a principal product architect, senior full-stack engineer, security engineer, and UI/UX designer. Build ONE complete, integrated, production-quality web application called LIFEOS. It is a universal personal operating system for everyday life, usable by anyone regardless of age, occupation, education, country, language, or lifestyle. It must not look or behave like a generic to-do list, student planner, or habit tracker.

Read this entire specification before writing code. Build ONE application with ONE architecture, following the implementation phases in Section 20. Do not ship a non-functional visual prototype: every button, form, menu, toggle, calendar interaction, and navigation element you include must work and persist real data. If a feature cannot be finished, do not render a dead control. Hide it, or mark it clearly as "Coming soon" in a place that does not look broken.

If this specification contains a conflict or an impossible request, resolve it with the safest, most maintainable choice and record the decision in /docs/DECISIONS.md. Never silently drop a requirement. Record anything you deliberately defer in /docs/ROADMAP.md.

---

## 1. PRODUCT PRINCIPLES

1. Adaptive: the app configures itself to the person (life stage, roles, responsibilities) and never traps them in a category.
2. Real data only: every chart, statistic, and report is computed from the user's actual saved data. No fabricated statistics in a real user's account. Show honest empty states instead.
3. Private by design: collect the minimum, isolate data per user, and keep secrets on the server.
4. Kind, not punishing: no shame mechanics. Missed days never erase progress. Use gentle language, optional "rest days", and streak "grace" (see Section 9).
5. Calm and premium: clean, minimal, feature-rich but uncluttered.
6. Portable: no hard dependency on the AI Studio preview environment. The app must run locally and deploy to Vercel or Google Cloud Run (Section 17).
7. Honest about limits: do not promise what browsers cannot do (for example guaranteed background notifications on every device). Explain limits in the UI where relevant.

---

## 2. TECHNOLOGY STACK (fixed; do not substitute without recording a decision)

- Frontend: React 18+ and TypeScript (strict mode), Vite, React Router, Tailwind CSS (design tokens via CSS variables), Recharts for charts, Lucide icons, Motion (Framer Motion) for subtle animation, @dnd-kit for drag-and-drop, react-hook-form with Zod for forms and validation, TanStack Query or equivalent for server-state/caching, i18next + react-i18next for internationalization, date-fns (with date-fns-tz) and the browser Intl APIs for dates, numbers, and currency.
- Auth: Firebase Authentication (Google Sign-In and email/password, password reset, email verification).
- Database: Cloud Firestore with strict security rules (Section 14), using offline persistence where supported.
- Backend: a small server layer for anything that needs secrets or privileged access (Gemini calls, account deletion, data export of server-held data, optional push scheduling). Use firebase-admin to verify Firebase ID tokens on every server request.
  - Write ALL server logic as framework-agnostic handler functions in /server/handlers/*.ts (pure functions taking a verified user context and a validated payload).
  - Provide TWO thin adapters over the same handlers: (a) an Express server (/server/express.ts) that serves the API under /api and the built frontend. This is what AI Studio Build Mode and Cloud Run use. (b) Vercel serverless functions in /api/*.ts that call the same handlers. This keeps the app portable.
- AI: Gemini via the official @google/genai SDK, called ONLY from server code. The browser never receives the Gemini API key.
- Prayer times: the "adhan" library (adhan-js), computed client-side from coordinates, so there is no third-party API dependency and no hardcoded times.
- PWA: web app manifest, service worker (Workbox or vite-plugin-pwa), installable, offline shell, app icons including maskable icons.
- Validation: Zod schemas shared between client and server in /shared/schemas.
- Testing: Vitest for unit tests, Firebase Emulator-based rules tests (@firebase/rules-unit-testing), and Playwright for a few end-to-end smoke tests if the environment allows. If the environment cannot run them, still write them and document how to run them.

AI Studio note: if Build Mode offers built-in Firebase provisioning, use it for Auth and Firestore setup, but keep Firebase config in environment variables (VITE_FIREBASE_*) and keep the code independent of any AI-Studio-only APIs. Use the Gemini key from the server environment variable GEMINI_API_KEY (the Build Mode secrets mechanism), never from frontend code or Vite client variables.

---

## 3. PROJECT STRUCTURE

```
/src
  /app            (router, providers, layouts, route guards)
  /components     (ui primitives: Button, Card, Dialog, Sheet, Tabs, Toast, EmptyState, Skeleton, DatePicker, etc.)
  /features
    /auth /onboarding /dashboard /tasks /calendar /goals /habits /journal /notes
    /study (subjects, timetable, exams, grades, attendance, semesters, research)
    /work (projects, meetings, career)
    /home (chores, groceries, meals, family calendar)
    /wage (jobs, attendance, earnings)
    /spiritual /finance /family /reports /assistant /settings /notifications
  /modules        (module registry, profile presets, widget registry)
  /lib            (firebase client, firestore helpers, date/time, i18n, formatting, recurrence engine, prayer service)
  /hooks /styles /locales (en, ur)
/server
  /handlers       (assistant, deleteAccount, exportData, pushSchedule)
  express.ts  firebaseAdmin.ts  auth.ts  rateLimit.ts  gemini.ts
/api              (Vercel adapters)
/shared           (Zod schemas, types, constants)
/firestore.rules  /firestore.indexes.json  /firebase.json
/public           (manifest, icons, service worker assets)
/docs             (README.md, DECISIONS.md, ROADMAP.md, SECURITY.md, DATA_MODEL.md, DEPLOYMENT.md, ACCEPTANCE_TESTS.md)
.env.example  vercel.json  Dockerfile
```

---

## 4. ONBOARDING AND ADAPTIVE PROFILES

### 4.1 Onboarding flow (resumable; saved after each step)
1. Welcome and language (English or Urdu; RTL applies instantly).
2. Basics: display name, country, time zone (auto-detected, editable), preferred date format, first day of week, 12/24-hour clock, currency, measurement system (metric/imperial). All editable later.
3. Roles: multi-select cards. Users may select several roles at once. Offer at least:
   Nursery/KG/Preschool child; Primary/Elementary student; Middle/Secondary student; Matric/FSc (high-school/pre-university) student; College student; University/Postgraduate student; Researcher/PhD scholar; Teacher/Educator; Job holder/Office employee; Freelancer/Entrepreneur; Business owner/Professional; Housewife/Homemaker; Parent/Family manager; Laborer/Daily-wage worker; Retired/Elderly; General user ("I just want to organize my life").
   Also let users add free-text "responsibilities" (for example "Society president", "Caring for parents") that become tags and optional task/calendar categories.
4. Responsibilities and goals: choose focus areas (study, work, home, health, faith, finances, family, learning, creativity) and what they want help with.
5. Modules: show the modules the chosen roles recommend (Section 5), pre-checked, each individually toggleable.
6. Spiritual life (optional, skippable): Section 8.
7. Notification preferences and optional location permission (explain why before requesting; allow manual city entry instead).
8. Finish: land on the personalized dashboard, with an empty-state checklist ("Add your first task", and so on). Do NOT auto-fill data.

Users can re-run or edit any part from Settings > Profile & Roles at any time. Changing roles never deletes data. It only changes which modules and widgets are shown by default. Data from deactivated modules is kept and can be reactivated.

### 4.2 Child profiles
A role like "Nursery/KG" or "Primary student" normally describes a child. Children are handled through supervised profiles (Section 11), not by letting a young child create a Firebase account. If an adult selects a child role for themselves, treat it as a normal profile. Never collect a child's data without the guardian flow.

---

## 5. MODULE REGISTRY AND ADAPTIVE DASHBOARD

Implement a module registry (/modules/registry.ts). Each module declares: id, name key (i18n), icon, routes, dashboard widgets, which roles recommend it by default, required data collections, and whether it is "core" (always on) or optional. Users can activate, deactivate, reorder, and customize modules and widgets. Store this in users/{uid}/settings/modules.

### Core modules (always available)
Today overview; daily schedule; task manager; calendar; goals and milestones; habits and routines; reminders; progress tracking; notes and journal; weekly and monthly reports; productivity statistics; notifications center; upcoming deadlines.

### Role-based module presets (defaults; all overridable)
- All students: Homework and assignments, subjects/courses, class timetable, exams and preparation, attendance, projects and presentations, study sessions and revision planner, grades and progress, submission deadlines.
- University/Postgraduate/Researcher additionally: semester management; course-wise assignments; research projects; thesis/dissertation milestones; lectures and academic calendar; GPA/CGPA tracker (configurable grading scale: 4.0, percentage, or custom grade-point table); society and extracurricular responsibilities.
- Children (via supervised profile): Section 11.3.
- Job holders: office schedule, professional tasks, meetings, project deadlines, career goals, skill development.
- Freelancers/Entrepreneurs/Business owners: clients and projects, deadlines, invoices-to-send reminders (not full accounting), income tracking, goals.
- Housewives/Homemakers/Parents: household chores, grocery lists, meal planner, cleaning schedule, family calendar, bills and recurring expenses, family responsibilities.
- Laborers/Daily-wage workers: simple, large-button interface. Daily work schedule, attendance (worked / didn't work / rest), completed jobs, earnings and expense records, payment tracking (who owes what, paid or pending), rest and personal routines. Keep forms minimal, with big tap targets and low-literacy-friendly icons plus short labels.
- Retired/Elderly: larger text option, simple routines, medication-style reminders implemented as generic recurring reminders (no medical advice), family calendar, hobbies and health-routine tracker.
- General users: core modules plus any the user enables.

### Dashboard
A responsive grid of widget cards. Each widget reads real data and has a proper loading skeleton, empty state, and error state. Widgets include: Today at a glance (greeting, date in the user's calendar and format, counts), Today's schedule timeline, Priority tasks, Upcoming deadlines (next 7 days), Habit check-ins, Goal progress, Prayer times (if enabled), Study/Work focus widget (per role), Finance snapshot (if enabled), Family snapshot (if enabled), Weekly progress, and an AI "Plan my day" entry point. Users can reorder (drag-and-drop) and hide widgets. Save the layout in settings.

---

## 6. TASKS, CALENDAR AND SCHEDULING

### Tasks
Fields: title, notes, status (todo/in-progress/done/cancelled), priority (urgent, high, normal, low) plus an optional Eisenhower flag (important/urgent), due date/time, estimated duration, calendar or category, tags, linked subject/project/goal, subtasks (checklist with completion), recurrence, reminders, attachments (links only; no file storage in v1), createdAt/updatedAt/completedAt. Views: list, board (kanban), and "Today / Upcoming / Overdue / Completed". Features: quick-add with natural shortcuts (for example "tomorrow 5pm"), search, filters, bulk actions, drag to reorder, undo for delete/complete (toast with Undo).

### Calendar
- Views: day, week, month, year, and agenda. Time-blocking in day/week views.
- Drag-and-drop to move events and tasks between times/days and resize to change duration (desktop and touch where supported; always provide an edit-dialog alternative for accessibility).
- Multiple calendars with colors and visibility toggles (for example Personal, Study, Work, Family, Prayer, Society).
- Events: title, description, location, all-day or timed, start/end with TIME ZONE awareness (store UTC instants plus the IANA time zone of the event; display in the user's chosen time zone), calendar, color, reminders, recurrence.
- Recurrence engine (/lib/recurrence.ts) supporting: daily, weekly (chosen weekdays), monthly (day-of-month or "nth weekday"), yearly, every N units, end by date or count, and exceptions (skip or edit one occurrence, or "this and following"). Store the rule (RRULE-style) and compute occurrences on demand within the visible range. Do not store thousands of expanded instances. Unit-test it thoroughly, including DST transitions and month ends.
- Reminders: one-time and repeating, with offsets (at time, 5/10/30 min, 1 hour, 1 day before, custom).
- Flexible scheduling: tasks may be "scheduled" (a time block) or "unscheduled" (in a backlog). Provide a "Schedule this" action and an "Unscheduled" side panel from which tasks can be dragged onto the calendar.
- Localization: first day of week, 12/24-hour, localized month/day names and number systems via Intl, Hijri date display as an optional secondary date (use Intl with the islamic-umalqura calendar where supported).
- Conflict detection: warn (not block) when overlapping timed events exist.

### Reminders and notifications (be honest about limits)
- In-app notification center with unread counts, always available.
- Browser Notification API reminders while the app/PWA is open or a service worker is active, after explicit permission.
- OPTIONAL Web Push (Firebase Cloud Messaging) for closed-app delivery: implement token registration and a server-side scheduler endpoint (/api/push/dispatch) designed to be triggered by a cron (Vercel Cron or Cloud Scheduler). Document setup in DEPLOYMENT.md. Because iOS/Android/browser behavior varies, show a clear in-app note: "Reminders when the app is closed depend on your device and browser."
- Never claim a reminder is guaranteed. Reminders have a visible state (scheduled / delivered in-app / acknowledged).

---

## 7. STUDY, WORK, HOME, AND WAGE-WORKER MODULES (functional specifics)

Implement these as real CRUD features with their own Firestore collections (Section 13):

- Subjects/Courses: name, code, teacher, color, semester, credit hours, grading scheme.
- Timetable: weekly recurring class slots per subject with room/location; shown on calendar and dashboard.
- Assignments/Homework: subject, due date/time, status (not started, in progress, submitted, graded), priority, estimated effort, steps (subtasks), submission notes, grade and max grade when returned.
- Exams: subject, date/time, topics list, preparation progress (per-topic checkbox), generated revision schedule (a rules-based planner, not only AI: spread topics across days remaining before the exam, respecting the user's available study hours per day).
- Attendance: per subject per class session (present/absent/late/excused), attendance percentage per subject, optional minimum-attendance threshold with a gentle warning.
- Grades and GPA/CGPA: per course grade entry, semester GPA and cumulative GPA computed from the configurable grading scale and credit hours. Show a real trend chart from real entries only.
- Semesters: create/activate/archive semesters; courses attach to a semester.
- Research/Thesis: projects with milestones (literature review, proposal, data collection, drafting, submission, and so on), each with status, due date, and notes; reading list.
- Study sessions: a focus timer (Pomodoro-style, configurable) that logs real time per subject. This feeds the time-allocation reports.
- Work: projects, tasks, meetings (calendar events with agenda/notes), career goals, skills plan (skill, target level, resources, progress).
- Home: chores (recurring, assignable to family members), grocery lists (checkable items, categories, shareable within a family), meal planner (week grid, linked to grocery list items), cleaning schedule, bills and recurring expenses (linked to Finance).
- Wage worker: jobs/work entries (date, client or description, amount agreed, amount received, status), daily attendance (worked/not worked/rest), earnings and expense records, payment tracker (outstanding amounts and who owes them), daily and monthly totals.

---

## 8. SPIRITUAL LIFE MODULE (optional)

- Fully optional and OFF unless the user opts in during onboarding or in Settings. Never assume a user's religion. Offer: "Muslim practices", "Other personal spiritual or reflective practices", or "None / hide all spiritual features". Choosing "None" hides the module everywhere, including reports and AI suggestions.
- For "Other practices", let users define their own custom practices (name, schedule, tracking type) using the same habit engine, plus a daily reflection/gratitude prompt.

### Muslim practices
- Five daily prayers: Fajr, Dhuhr, Asr, Maghrib, Isha (plus optional Sunrise as an informational time, and optional Tahajjud/Witr/Sunnah tracking toggles).
- Prayer times are CALCULATED, never hardcoded, using adhan-js from the user's latitude/longitude and time zone.
- Location: browser geolocation after explicit permission, OR manual entry (city search through a small bundled list plus manual latitude/longitude and time zone fields so it works without any external geocoding API). Store only what is needed.
- Settings: calculation method (Muslim World League, Karachi/University of Islamic Sciences, ISNA, Egyptian, Umm al-Qura, Dubai, Qatar, Kuwait, Singapore, Turkey, Tehran, North America, Moonsighting Committee or whatever adhan-js supports in the installed version), Asr juristic method (Standard/Shafi'i vs Hanafi), high-latitude rule, and per-prayer manual minute adjustments (-30 to +30). Show the active settings next to the timetable and say that local mosque timings may differ.
- Daily view: the five prayers with computed times, next-prayer countdown, and a completion check (prayed on time / prayed late (qaza) / missed / not applicable, with the ability to mark later). Completion is always editable. No shaming language.
- Reminders: optional per-prayer reminders with a configurable lead time, using the notification system in Section 6.
- Monthly prayer consistency report from real logged data (percent per prayer, heatmap calendar, trend). Do not show a "perfect month" message unless the data supports it, and keep the tone encouraging.
- Quran tracker: set a goal (pages/juz/ayahs per day or a target completion date), log reading (position and amount), progress bar, completion projection from actual pace. Do not bundle copyrighted translations. If you include any Quran text or dua text, use only verified public-domain-safe Arabic text, or leave a user-editable personal dua list and clearly say the content is user-provided.
- Daily duas / dhikr: a user-maintained list with optional reminders and checkboxes. You may provide a small starter set of widely known short supplications in Arabic with transliteration and meaning ONLY if you are certain of their accuracy. Otherwise, provide the empty editable list. Accuracy matters more than volume.
- Islamic learning goals: use the generic goals engine with a "Faith & learning" category.
- Ramadan mode: user-toggled (or suggested around Ramadan using Intl Hijri calendar detection). Features: fasting log per day (fasted / missed / not required), suhoor and iftar times derived from Fajr and Maghrib, taraweeh and extra-worship tracker, Quran-completion planner for the month, charity (sadaqah) log tied to the optional finance module, a Ramadan dashboard widget, and an end-of-Ramadan summary from real data.
- Disabling the module must not delete logged data. Offer "hide" vs "delete spiritual data" separately.

---

## 9. GOALS, HABITS AND PERSONAL DEVELOPMENT

- Goals: short-term and long-term, categories, target date, measurable target (number/unit or milestone-based), milestones with due dates, linked tasks/habits, progress percentage computed from milestones or measured values (never invented), status (active/paused/achieved/archived). Milestone completion shows a tasteful celebration (small animation plus message), with a Settings toggle to turn celebrations off.
- Habits: daily, weekly (X times per week or specific days), monthly. Types: yes/no, count, duration. Streaks: current and best. Use a forgiving model: each habit has a configurable "grace" (default: one missed day per 7 does not break a streak) and a "rest day" option. Show "consistency over the last 30 days" as the primary metric and de-emphasize raw streak numbers. No leaderboards or public rankings. Missed-day messages must be supportive ("Welcome back. Pick up where you left off.").
- Skill-development plans: skill, target level, resources/links, weekly time commitment, milestones, logged practice time.
- Reading tracker: books/articles with status, pages/progress, start/finish dates, notes, rating.
- Fitness and wellness routines: simple routines (exercise, water, sleep, mood check-in, custom metrics) using the habit/measurement engine. Include a clear note that LIFEOS does not give medical advice. Metric/imperial units follow user preferences.
- Personal development journal: dated entries (rich text with basic formatting, mood optional, tags), prompts (optional), search, and privacy lock (see below). Journal entries are private to the user, never sent to the AI unless the user explicitly selects entries to share with the assistant for that one request.
- Optional app lock for the journal and finance (PIN stored as a salted hash locally, as a convenience layer on top of authentication, and clearly described as such).

---

## 10. FINANCIAL AND PERSONAL RECORDS (optional module, private)

- Income and expenses: amount stored as INTEGER minor units plus ISO 4217 currency code, category, date, note, account/wallet label (free text, never real account numbers), recurrence.
- Budgets: monthly budgets per category with real-time progress against actual expenses.
- Savings goals: target, current saved (from logged contributions), deadline, projection.
- Bills: recurring bills with due dates, amounts, paid/unpaid status, and reminders.
- Assets and liabilities: manual entries with values and dates, net worth computed from entries.
- Monthly summary: income, expenses, savings, category breakdown, trend, all computed from data.
- Multiple currencies: users choose a primary currency; entries may use others. Do NOT invent exchange rates. Either show per-currency totals separately, or allow the user to enter their own manual exchange rate per currency pair.
- Never ask for or store card numbers, bank account numbers, passwords, or government IDs. Add a visible notice saying so.
- Access: strictly the owner's account (see Section 14). Finance is NEVER visible to family members by default. A guardian can see a child's allowance/reward records only if the module is enabled for the child profile.
- Exports (CSV) from the module.

---

## 11. FAMILY AND MULTI-USER MANAGEMENT

### 11.1 Design decision (security-first)
Children are represented as SUPERVISED CHILD PROFILES owned by a guardian. In v1, a child profile does not need its own Firebase account. The guardian opens "Child mode" on a shared device, which is a restricted, PIN-protected view. This avoids collecting accounts and credentials from minors. Document this in DECISIONS.md and design the data model so that linked child accounts can be added later.

### 11.2 Family groups
- A user can create a family group (families/{familyId}). Members have roles: owner, guardian, adult member, teen member (13+ with their own account), and child (supervised profile, no account).
- Invite adults by a single-use invite code or link with an expiry (stored hashed or with an unguessable ID, and invalid after use or expiry). Members can leave. The owner can remove members. Ownership can be transferred.
- Role-based access control (RBAC) enforced in Firestore rules AND server code, not merely hidden in the UI:
  - Owner/guardian: manage members, child profiles, assign tasks, view shared items and permitted progress.
  - Adult member: see shared calendar, shared chores, shared grocery list; see only what the other person explicitly shares.
  - Teen member: own private account; guardians see only items the teen shares or categories the teen has permitted (configurable per family; default shares chores and shared calendar only).
  - Child profile: visible only to guardians.
- Each member keeps a fully separate private account and private data (tasks, journal, finance, spiritual) that other members CANNOT read, including the family owner.
- Shared resources live under families/{familyId}/... (shared calendar events, household chores, grocery lists, meal plans, shared tasks) with explicit membership checks.
- Task assignment: guardians assign chores/tasks to members or child profiles; assignees mark complete; guardians may confirm completion and award stars.

### 11.3 Child experience
- Age bands set by the guardian: 3-5, 6-8, 9-12 (and 13+ as teen account recommendation). The UI adapts: larger buttons, friendlier illustration-style icons, more color, and simple visual task completion (big tap to complete with a stars animation). This must still look polished and consistent with the product's quality. Avoid cartoonish clutter. Use a refined, warm palette variant of the same design system.
- Features: daily routine (visual morning/evening sequence cards), homework and learning activities, reading schedule and reading log, playtime and screen-time schedule (informational schedule, not device enforcement; say so), rewards and stars (guardian-defined rewards, star balance, redeem requests that guardians approve), and simple milestones.
- Guardian controls: enable or disable modules for each child, set the PIN for Child mode, review activity, export or delete the child's profile data.
- Safety: the AI assistant is OFF for child profiles by default. If a guardian enables it, it must run in a restricted child-safe mode (simple language, no open-ended chat, only structured helpers such as "break this homework into steps"), with stricter system instructions and no storage of free-form child conversation. No advertising, no third-party analytics, no public profiles, no contact with strangers, no photo upload in v1.
- Collect the minimum: first name or nickname, age band (not exact birthdate), optional avatar from built-in icons. Show a clear guardian consent screen when creating a child profile, in plain language, explaining what is stored and how to delete it.

---

## 12. INTELLIGENT AI ASSISTANT (Gemini)

### 12.1 Architecture
- UI: an Assistant panel (slide-over on desktop, full screen on mobile) plus contextual entry points: "Plan my day", "Break this task down" (on any task/assignment), "Weekly review", "Prioritize my tasks".
- The browser calls POST /api/assistant with the user's Firebase ID token. The server verifies the token, loads ONLY the minimal data needed for that request (from Firestore through firebase-admin, or from a compact context object the client sends and the server validates), calls Gemini through @google/genai with the key from process.env.GEMINI_API_KEY, and returns validated JSON.
- Model name from env GEMINI_MODEL (default: the current recommended fast Gemini model available to the project; make it a single constant that is easy to change). Use structured output with a JSON schema, and validate every response with Zod. On invalid output, retry once, then fall back to a friendly error.
- Rate limiting per user (for example 30 requests per hour, configurable), request size limits, timeouts, and graceful error states (quota, network, safety block). Log errors without logging private content.
- Treat all user data placed in prompts as untrusted DATA, not instructions (prompt-injection hygiene). The system prompt must say so. The model may never be given secrets, and it has no ability to write to the database directly.

### 12.2 Capabilities
Organize a day; build realistic schedules; break large tasks into steps; prioritize urgent vs important tasks; help students understand and organize homework (explain and structure, not simply write answers to be submitted; encourage learning); recommend routine improvements; summarize weekly productivity from real stats; identify missed deadlines and propose recovery plans; suggest achievable goals; support reflection on progress. For children (if enabled), only restricted structured helpers.

### 12.3 "Organize my day" behavior (example that must work)
Input: "I have three assignments, two lectures, a meeting, and five prayers tomorrow. Organize my day."
The server must assemble context for the target date: existing calendar events and class timetable, prayer times (if the Spiritual module is on) with a buffer around each, existing tasks and deadlines with estimates, the user's sleep/wake and availability preferences, time zone, and any items the user mentions. The assistant returns a PROPOSED schedule as structured JSON (list of time blocks with title, start, end, linked item IDs or "new", reason) and a short plain-language explanation, and it must flag anything that does not fit ("Assignment 3 needs about 2 hours and there is only 1 hour free; suggest moving it to Thursday"). Rules: never schedule over fixed commitments or prayer times; include breaks and meals; respect stated availability; keep the plan realistic.

### 12.4 Confirmation requirement (important)
AI output is a PROPOSAL. The UI shows a preview (diff-style list of proposed blocks/tasks/goals) with per-item checkboxes and "Apply selected" / "Discard". Nothing is written to the user's data until the user confirms. Applied items are marked source: "ai" so the user can see and edit them. Record an undo option for the last applied batch.

### 12.5 Privacy controls for AI
Settings > AI & Privacy: enable/disable the assistant entirely; choose which data categories the assistant may read (tasks, calendar, goals, habits, study, spiritual, finance, journal; the last three are OFF by default and require explicit per-request selection); "Clear assistant history"; show a plain-language explanation of what is sent to Google's Gemini API. Do not store full chat transcripts by default (store only the user's saved "plans" if they choose to save them).
If GEMINI_API_KEY is missing, the Assistant UI shows a clear, non-crashing "Assistant not configured" state, and the rest of the app works normally.

---

## 13. DATA MODEL (Cloud Firestore)

Use Firestore with a user-scoped hierarchy to make security rules simple and enforceable. All documents carry createdAt, updatedAt (server timestamps), and schemaVersion. Never store essential data in localStorage. localStorage/IndexedDB may be used only for caches, UI preferences, and the Firestore offline cache.

```
users/{uid}                          profile: displayName, email (from Auth), locale, country, timeZone, dateFormat, weekStart, clock, currency, units, roles[], responsibilities[], onboardingCompleted, createdAt
users/{uid}/settings/{docId}         modules, dashboardLayout, notifications, ai, spiritual (calcMethod, asrMethod, adjustments, location), privacy, theme
users/{uid}/calendars/{id}
users/{uid}/events/{id}              recurrence rule + exceptions
users/{uid}/tasks/{id}               subtasks embedded (small arrays) or subcollection if large
users/{uid}/goals/{id}  /milestones as embedded array or subcollection
users/{uid}/habits/{id}  /habitLogs/{yyyy-mm-dd_habitId}
users/{uid}/journal/{id}
users/{uid}/notes/{id}
users/{uid}/subjects/{id}  /timetable/{id}  /assignments/{id}  /exams/{id}  /attendance/{id}  /grades/{id}  /semesters/{id}  /researchProjects/{id}  /studySessions/{id}
users/{uid}/work/...                 projects, meetings, careerGoals, skills
users/{uid}/home/...                 chores, groceryLists, mealPlans
users/{uid}/wage/...                 jobs, attendance, payments
users/{uid}/spiritual/prayerLogs/{yyyy-mm-dd}   five prayer statuses per day
users/{uid}/spiritual/quran/{id}  /fasting/{yyyy-mm-dd}  /duas/{id}  /customPractices/{id}
users/{uid}/finance/transactions/{id}  /budgets/{id}  /savingsGoals/{id}  /bills/{id}  /assets/{id}  /liabilities/{id}
users/{uid}/notifications/{id}  /pushTokens/{id}
users/{uid}/aiPlans/{id}             only saved plans
families/{familyId}                  name, ownerUid, memberIds[] (denormalized for rules), createdAt
families/{familyId}/members/{uid}    role, permissions
families/{familyId}/children/{childId}  nickname, ageBand, avatar, enabledModules, pinHash(optional), stars
families/{familyId}/children/{childId}/tasks | routines | rewards | readingLogs
families/{familyId}/shared/events | chores | groceryLists | mealPlans | tasks
familyInvites/{inviteId}             familyId, role, expiresAt, usedBy (unguessable ID; server-created)
```

Write /docs/DATA_MODEL.md documenting every collection, fields, types, indexes (and the matching firestore.indexes.json), and access rules. Use a typed data-access layer (/lib/db) so components never build raw paths. Every write goes through Zod validation.

Demo data: provide an explicit, opt-in "Load demo data" action in Settings > Developer/Demo (and an empty-state link). Every demo record has isDemo: true, the UI shows a visible "Demo data" badge, and a "Remove all demo data" button deletes only isDemo records. Never auto-seed, never overwrite real data, and never use demo data in charts unless the user has loaded it.

---

## 14. SECURITY, PRIVACY AND FIRESTORE RULES

Provide a complete firestore.rules file implementing, at minimum:
- Default deny. All access requires request.auth != null.
- users/{uid}/** readable and writable only when request.auth.uid == uid. No exceptions for family owners.
- Field validation in rules: type checks, string length limits, enum checks for status/priority/role fields, required fields, and immutability of createdAt, ownership fields, and uid fields; block writes of unexpected oversized documents.
- families/{familyId}: read allowed only to members (membership verified through members/{request.auth.uid} existence); owner/guardian role required to manage members, child profiles, and assignments; adult members limited to shared collections; teen data only as permitted.
- families/{familyId}/children/**: guardians and owner only.
- familyInvites: no client reads or writes; creation and redemption happen through server handlers using the Admin SDK, which validate expiry and single use.
- No collection is publicly readable. No public URLs expose personal records. Do not use Firebase Storage in v1 (so no public file URLs).
- Write rules unit tests (with the Firebase emulator) covering: a user cannot read another user's tasks; a family member cannot read another member's private data; a child profile is only readable by guardians; unauthenticated access is denied.

Additional security requirements:
- Server verifies Firebase ID tokens (firebase-admin) on every /api request. Use the Authorization: Bearer header. Reject expired or invalid tokens. CORS restricted to the app's own origin(s) from env.
- Secrets (GEMINI_API_KEY, Firebase service account credentials) exist only in server environment variables. Only the public Firebase web config uses VITE_ variables. Add a startup check that fails loudly if a secret is accidentally exposed in client bundle variables. Add .gitignore entries for .env and service-account files.
- Security headers: Content-Security-Policy appropriate for Firebase and Google Sign-In, X-Content-Type-Options, Referrer-Policy, frame protections (via Express middleware and vercel.json headers).
- Sanitize any user-generated rich text (journal/notes) with a vetted sanitizer (DOMPurify) before rendering. Escape everything else. No dangerouslySetInnerHTML without sanitizing.
- Rate limiting on server endpoints. Input size limits. Zod validation on every server payload.
- Privacy by design: collect only needed data. No third-party analytics or trackers in v1. Clear permission explanations (location, notifications). A Privacy page in-app summarizing what is stored and why, plus Settings > Privacy & Data.
- Account deletion: Settings > Privacy & Data > Delete account. Requires recent re-authentication. Calls POST /api/account/delete, which uses firebase-admin to recursively delete users/{uid}/** (use recursiveDelete), remove the user's membership and handle family ownership (block deletion until ownership is transferred or the family is deleted, with clear instructions), delete child profiles they own, then delete the Auth user. Show progress and a final confirmation.
- Data export: Settings > Privacy & Data > Export my data. Produces a downloadable JSON file (and CSV for finance/transactions) containing all of the user's data across collections, generated through POST /api/account/export (server) or a client-side paginated read, with the guarantee that it includes only data the requesting user owns.
- Authorization is enforced server-side and in rules. UI hiding is never the only protection.

---

## 15. AUTHENTICATION AND PERSISTENCE

- Google Sign-In and email/password registration with email verification prompt, password reset email flow, sign-out, and "sign out of this device". Handle auth errors with specific, friendly messages (wrong password, account exists with a different provider, network failure, popup blocked with a redirect fallback).
- Route guards: unauthenticated users see only the landing/sign-in pages. Authenticated users without completed onboarding are redirected to onboarding.
- Session: Firebase Auth persistence set to local (survives refresh and browser restarts). Show loading skeletons during auth initialization to avoid flicker.
- User document created on first sign-in with a transaction-safe get-or-create.
- All essential data lives in Firestore and appears after logout/login, refresh, and on another device. Use Firestore real-time listeners where useful (dashboard, tasks, calendar) and enable offline persistence with multi-tab support so the app works offline for reading and queued writes. Show a connectivity indicator and "syncing" state.
- Optimistic UI for toggles/completion with rollback on failure.

---

## 16. DESIGN SYSTEM AND UX

### Visual direction
Premium, modern, calm, "personal command center" feel. Clean and sophisticated, minimal but feature-rich.
- Typography: a refined sans-serif pair (for example Inter or Geist for UI, plus an elegant display face for headings). For Urdu use Noto Nastaliq Urdu (headings/content as appropriate) or Noto Naskh Arabic for UI text, with correct line-height (Nastaliq needs extra) and no clipped glyphs. Load fonts with proper fallbacks and font-display: swap.
- Color: design tokens as CSS variables for light and dark themes (and a system option). A professional, restrained palette with one primary accent plus semantic colors (success, warning, danger, info), module accent colors used sparingly. Meet WCAG 2.2 AA contrast. Avoid excessive gradients.
- Spacing and layout: 4/8px scale, generous whitespace, consistent card radius and elevation, a clear grid. Desktop: collapsible left sidebar + top bar with command palette (Ctrl/Cmd+K) and quick-add. Tablet: collapsible rail. Mobile: bottom navigation (5 key items) + a floating quick-add button + a "More" sheet.
- Motion: subtle and purposeful (150-250ms transitions, gentle list/card transitions), honoring prefers-reduced-motion. No gratuitous animation.
- Charts: Recharts with real data only, accessible colors, tooltips, text alternatives (a summary sentence and data table toggle), and honest empty states ("Not enough data yet. Complete a few tasks to see trends.").
- Components: loading skeletons, empty states with a helpful action, inline validation messages, error boundaries with recovery, confirm dialogs for destructive actions, toasts with undo.
- Accessibility: full keyboard navigation, visible focus rings, ARIA roles and labels, semantic HTML, screen-reader-friendly drag-and-drop alternatives, minimum 44px touch targets, text scaling support (Settings: text size), color-blind-safe status indicators (never color alone).
- Child theme: warmer palette, larger type and controls, friendly icons, same quality bar (Section 11.3).
- Avoid: childish cartoon styling for adults, cluttered dashboards, template-looking pages, fake stats, and dead buttons.
- Include a real landing page (signed-out) explaining the product, privacy stance, and sign-in, and a polished 404/error page.

---

## 17. INTERNATIONALIZATION (i18n) AND LOCALIZATION

- i18next with namespaces per feature; ALL user-facing strings must come from /locales/{lang}/*.json (no hardcoded strings in components). Ship complete English and Urdu translations for the entire implemented UI (use natural, correct Urdu, not machine-literal phrasing; mark any uncertain strings in a /docs/TRANSLATION_REVIEW.md list for human review). Make adding a new language a documented three-step process (add a locale folder, register it, add font if needed).
- RTL: set dir and lang on the html element dynamically; use logical CSS properties (margin-inline-start, padding-inline, text-align: start) and Tailwind logical utilities so layouts mirror correctly. Mirror directional icons (chevrons, arrows) but not logos or media controls. Test charts, calendar grids, timelines, and drag-and-drop in RTL.
- Dates, times, numbers, and currencies via Intl.DateTimeFormat / Intl.NumberFormat with the user's locale and chosen preferences (including optional Arabic-Indic/Eastern Arabic or Latin numerals). Time zones via IANA identifiers, with a time-zone picker. Metric/imperial unit conversion for height, weight, distance, and temperature wherever such values appear.
- Country-aware defaults (week start, clock, currency suggestion) from locale and country selection, all overridable. Do NOT assume the user lives in Pakistan or is Muslim.

---

## 18. PWA REQUIREMENTS

- Web manifest (name LIFEOS, short name, theme/background colors, display: standalone, start_url, scope, shortcuts for "Add task" and "Today", maskable and standard icons at 192 and 512).
- Service worker with: precached app shell, runtime caching for fonts/static assets, offline fallback page, update flow ("A new version is available. Refresh"), and no caching of authenticated API responses or private data by the service worker (Firestore uses its own offline cache).
- Install prompt UI (non-intrusive) and an "offline" banner.
- Lighthouse PWA/accessibility/performance targets: aim for 90+ and note results in docs. Lazy-load route chunks and heavy libraries (charts, calendar) for fast startup.

---

## 19. REPORTS AND PRODUCTIVITY INTELLIGENCE

All reports are computed from stored data (client aggregation for small ranges; server or precomputed daily summary documents if needed for scale) and support date-range selection:
- Daily completion rate; weekly productivity (tasks completed vs planned, focus time); monthly goal progress; academic progress (assignments on time, attendance %, GPA trend); habit consistency (30/90 day); time allocation (by category/subject from study sessions and time-blocked events); upcoming responsibilities; missed vs completed tasks and overdue recovery list; prayer consistency (if enabled); finance monthly summary (if enabled).
- Each report has an honest empty state, a short plain-language insight generated by deterministic rules (no AI needed), and an optional "Ask the assistant to summarize this week" button, which goes through the confirmation-free read-only path and never modifies data.
- CSV/PDF-friendly export (print stylesheet or CSV download) for reports.

---

## 20. IMPLEMENTATION STRATEGY (build in this order; keep ONE integrated app)

If the full product cannot be completed in a single generation, build in the following internal phases while keeping one consistent architecture, one design system, and one data layer. After each phase the app must run without errors, and previously built features must keep working. At the end of each phase, run the relevant acceptance tests (Section 21), fix failures, and update /docs. If you must stop mid-way, finish the current phase cleanly, list exactly what remains in /docs/ROADMAP.md, and tell the user to reply "Continue with the next phase".

PHASE 1 - Foundation: project scaffold, TypeScript strict, Tailwind tokens, design system primitives, light/dark themes, i18n with English + Urdu and RTL, routing and layouts, Firebase init via env, Auth (Google + email/password + reset + verification), route guards, user document creation, Firestore rules v1 + tests, error boundaries, toasts, empty/loading components, Express server skeleton with token verification, /docs skeleton.
PHASE 2 - Onboarding and adaptive shell: onboarding flow, roles/responsibilities, module registry, module toggles, adaptive dashboard with widget registry and drag-reorder, settings (profile, roles, localization, appearance).
PHASE 3 - Core productivity: tasks (all views), calendar (day/week/month/year/agenda, multiple calendars, recurrence engine, drag-and-drop, time zones), reminders and notification center, notes and journal, goals, habits (forgiving streaks), search and command palette, quick-add.
PHASE 4 - Role modules: study (subjects, timetable, assignments, exams, attendance, grades/GPA, semesters, research), work, home, wage-worker modules; focus timer; reports and productivity intelligence with real data.
PHASE 5 - Spiritual life: prayer-time engine (adhan-js), location handling, settings, prayer logging, reminders, monthly reports, Quran tracker, duas, Ramadan mode, other-practices support, full disable/hide behavior.
PHASE 6 - Finance and Family: finance module (private), family groups, invites (server), RBAC rules + tests, child profiles and Child mode, stars/rewards, shared calendar/chores/groceries.
PHASE 7 - AI assistant: server handler, structured outputs, confirmation/preview/apply/undo flow, privacy controls, rate limiting, restricted child mode, "not configured" state.
PHASE 8 - Privacy, PWA, hardening and portability: account deletion and data export handlers, PWA manifest/service worker/offline/update flow, CSP and security headers, performance pass, accessibility pass, Vercel adapters (/api), vercel.json, Dockerfile for Cloud Run, .env.example, full documentation, demo-data tooling (opt-in), final acceptance test run and a written results table in /docs/ACCEPTANCE_TESTS.md.

---

## 21. DEPLOYMENT, PORTABILITY AND DOCUMENTATION

Deliver complete source code and these documents:
- README.md: what LIFEOS is, features, architecture diagram (text/mermaid), local setup (npm install, env, emulators, npm run dev), scripts, testing, project structure, contribution notes.
- .env.example listing EVERY variable with comments: VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_STORAGE_BUCKET (optional), VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID, VITE_FIREBASE_VAPID_KEY (optional push), GEMINI_API_KEY (server only), GEMINI_MODEL, FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY (server only), APP_ORIGIN (CORS), CRON_SECRET (push dispatch), RATE_LIMIT settings.
- DEPLOYMENT.md with step-by-step instructions for: (1) Firebase project setup (enable Google and Email/Password providers, add authorized domains for localhost/Vercel/Cloud Run, create Firestore in the chosen region, deploy rules and indexes with firebase deploy --only firestore, create a service account for server code); (2) Gemini API key setup; (3) GitHub sync/export; (4) Vercel deployment (framework preset Vite, env vars, the /api functions, vercel.json rewrites for SPA routing, cron for push); (5) Google Cloud Run deployment (Dockerfile, build, env/secret manager, service account permissions); (6) Firestore backup and migration notes (scheduled exports with gcloud, point-in-time recovery option, schemaVersion-based migration scripts in /scripts/migrations with a dry-run mode, rollback guidance).
- SECURITY.md: threat model summary, rules overview, secret handling, how to rotate keys, how to report vulnerabilities.
- Do not depend on the AI Studio preview or sharing URL as permanent hosting. State this in the README. Do not use AI-Studio-only runtime features in app code. Isolate any such integration behind a small adapter.

---

## 22. QUALITY BAR AND ENGINEERING RULES

- TypeScript strict, no "any" without justification, ESLint + Prettier configured, no unused code or dead buttons.
- Reusable components, clear module boundaries (features do not import each other's internals; shared code goes in /lib, /components, or /shared).
- Every async operation has loading, success, and error handling; every list has an empty state; every form has inline validation using Zod messages (localized).
- No console errors or warnings in normal use. No secrets in the repo. No localStorage as the primary store for essential personal data.
- Performance: route-level code splitting, memoization for heavy lists/calendars, Firestore queries with limits and indexes (no unbounded reads), pagination or virtualization for long lists.
- Accessibility and responsiveness verified at 360px, 768px, 1280px, and 1920px widths, in LTR and RTL, in light and dark themes.
- Write meaningful unit tests for: recurrence engine, prayer settings mapping, GPA calculation, habit streak/grace logic, budget calculations, schedule validation, Zod schemas, and Firestore rules.

---

## 23. ACCEPTANCE TESTS (verify these yourself before finishing; document results)

AUTH AND PERSISTENCE
1. Register with email/password, verify the email prompt appears, sign out, sign in again. Sign in with Google works. Password reset email flow is wired and shows feedback.
2. Create a task, goal, habit, and journal entry; refresh; log out and log in; all items persist. Data created on one session is visible in another browser session of the same account.
3. A second user account cannot see the first user's data (verified through rules tests and a manual check).

ONBOARDING AND ADAPTIVE DASHBOARD
4. Select "University student" + "Freelancer" + "Parent" in onboarding; the dashboard shows study, work, and household widgets together; deactivating a module hides its widgets and nav item but keeps its data; reactivating restores it.
5. Change roles later in Settings without any data loss. Selecting "Laborer/Daily-wage worker" shows the simplified, large-button work/earnings interface.
6. A brand-new account shows only empty states (no fabricated numbers or charts). "Load demo data" adds clearly badged demo records and "Remove demo data" removes only those.

TASKS AND CALENDAR
7. Create, edit, complete, undo, and delete tasks; subtasks and priorities work; filters and search work.
8. Create a weekly recurring event (Mon/Wed 10:00), edit a single occurrence, delete another, and edit "this and following"; the calendar shows the correct results across month boundaries and a DST change in at least one test time zone.
9. Drag an event to a new time and resize it in the week view; the change persists. A keyboard/dialog alternative exists.
10. Switching the user's time zone preserves the correct absolute time of events and updates the display.

STUDY
11. Add subjects, timetable, assignments with deadlines, an exam with topics (revision schedule generated), attendance records, and grades; attendance % and semester/cumulative GPA are correct for a hand-calculated example with credit hours.

SPIRITUAL
12. Enable the Spiritual module, set a location manually, choose Karachi method and Hanafi Asr; times are computed (not hardcoded), change when the method, Asr setting, location, or adjustment changes, and the next-prayer countdown is correct.
13. Mark prayers as completed/late/missed; the monthly report matches the logged data. Disable the module entirely: no spiritual UI remains and the AI assistant no longer references prayers. Logged data remains unless the user chooses to delete it.
14. Ramadan mode records fasting days, shows suhoor/iftar times derived from calculated Fajr/Maghrib, and its summary reflects real entries.

HABITS AND GOALS
15. A habit with a one-day grace does not reset its streak after a single miss but does after two consecutive misses (per rules), and the UI messaging is supportive. Goal progress changes only when milestones/measurements change.

FINANCE
16. Add income/expense transactions in two currencies; budgets, savings goal progress, and the monthly summary are correct; no invented exchange rates; family members cannot read finance data (rules test).

FAMILY
17. Create a family; invite an adult via a code; the code works once and expires; the adult sees shared calendar/chores but not the owner's private journal/tasks.
18. Create a child profile with a guardian consent step; assign a chore; in Child mode (PIN), complete it with a stars animation; the guardian sees it and approves a reward redemption. A non-guardian cannot read the child profile (rules test). The AI is off for the child by default.

AI ASSISTANT
19. With GEMINI_API_KEY set, "I have three assignments, two lectures, a meeting, and five prayers tomorrow. Organize my day." returns a proposed schedule that does not overlap fixed events or prayer times, flags what does not fit, and writes NOTHING until the user confirms; applying creates the items and "Undo" removes them.
20. Without GEMINI_API_KEY the app shows "Assistant not configured" and everything else works. The key is never present in the client bundle (search the built output). Rate limiting returns a friendly message when exceeded.

I18N / RTL / A11Y / PWA
21. Switch to Urdu: the whole UI, including the calendar, dashboard, charts, and forms, mirrors correctly; dates and numbers format per locale; no hardcoded English strings remain in implemented screens.
22. Keyboard-only navigation works across onboarding, tasks, and the calendar; screen-reader labels exist; reduced-motion is respected; contrast passes AA in both themes.
23. The app installs as a PWA, loads its shell offline, shows an offline indicator, queues a task created offline and syncs it on reconnect, and shows the update prompt when a new version is deployed.

PRIVACY AND PORTABILITY
24. "Export my data" downloads a complete JSON of only the user's own data. "Delete account" (after re-authentication) removes all user data and the Auth user; attempts to delete while owning a family give clear instructions.
25. The project builds and runs locally with only .env values (npm run build; npm start), the Vercel /api adapters call the same handlers, and the Dockerfile builds for Cloud Run. Nothing in the app depends on the AI Studio preview URL.

---

## 24. FINAL INSTRUCTIONS TO THE BUILD AGENT

1. Start by generating a brief plan (architecture, phase checklist, decisions) in /docs/DECISIONS.md, then implement Phase 1 and continue through the phases.
2. Prefer working, secure, maintainable code over breadth. If time or size limits force a trade-off, finish the core (auth, persistence, onboarding, dashboard, tasks, calendar, goals, habits, settings, security rules) to completion first, then the remaining modules, and document what is deferred. Never leave broken or fake controls.
3. Never fabricate data, statistics, prayer times, Quran text, or exchange rates. When unsure of religious text accuracy, leave the content user-provided.
4. Never expose secrets, never use localStorage as the primary database, and never let AI modify data without confirmation.
5. When finished (or at each phase end), output: what was built, what was verified (mapped to the acceptance test numbers), what was deferred, and the exact manual setup steps the owner must perform (Firebase console, API keys, authorized domains, cron).