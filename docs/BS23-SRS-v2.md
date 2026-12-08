# BS23 Training Workspace — Software Requirements Specification (as built)

| Field | Value |
| --- | --- |
| Version | 2.0 (draft), 8 December 2026 |
| Source of truth | `origin/develop`, commit `d7f5121` |
| Companion | `BS23-PRD-v2.md` (goals, users, scope, known gaps G1–G14) |
| Verification | Written from reading the code; the application and tests were not run |

IDs below (for example `SR-AUTH-01`) are new to this document. They are not the older SRS IDs used in module READMEs. Statements describe current behaviour; "shall" means the current build must keep it.

## 1. System overview

```
Browser ── Next.js web (apps/web, :3000) ── HTTPS/JSON ── NestJS API (apps/api, :4000) ── PostgreSQL (Prisma 7)
                                                              ├── OpenRouter (AI)     ├── Brevo (account email, optional)
                                                              ├── YouTube Data API    └── Supabase storage (course files)
```

- Monorepo: pnpm and Turborepo. `packages/contracts` holds shared request and response types.
- The API has no global route prefix. CORS allows the origin in `WEB_ORIGIN`.
- Organisation time zone is Asia/Dhaka (UTC+6). Weekend is Friday and Saturday.

## 2. General requirements

| ID | Requirement |
| --- | --- |
| SR-GEN-01 | Controllers shall only validate input and call a service; business rules shall live in services, not in the web app |
| SR-GEN-02 | Identity shall come only from `req.user` (`sub`, `sid`, `workspaceId`, `role`); never from headers, query or body |
| SR-GEN-03 | Every query shall filter by the caller's workspace |
| SR-GEN-04 | A PM shall read every user of the workspace but change only users they manage (`User.pmId`); otherwise `403` (`FORBIDDEN_SCOPE` where used). Module-specific exceptions are stated below |
| SR-GEN-05 | A module shall not write another module's tables; it uses exported services or outbox events |
| SR-GEN-06 | The API shall refuse to start on invalid configuration and name the variable |

## 3. Functional requirements

### 3.1 Identity (`/auth`)
| ID | Requirement |
| --- | --- |
| SR-AUTH-01 | Login by email or ID and password; access token lives 15 minutes; session 7 days, 30 days when remembered |
| SR-AUTH-02 | The guard shall check the live session on every request and load role and workspace from the database |
| SR-AUTH-03 | Password length 8–128. A temporary password shall be changed before other actions. A new password must differ from the current one |
| SR-AUTH-04 | Password reset token is single use and expires after 30 minutes |
| SR-AUTH-05 | Rate limits (defaults, configurable): login 10 per 15 minutes per IP and identifier; forgot password 3 per minute per IP; account creation 60 per hour per IP |
| SR-AUTH-06 | Only a PM creates accounts. New IDs are `BS` plus four digits. Email is unique across PM and user accounts. Departure date must be after onboarding date and in the future; at least one team |
| SR-AUTH-07 | Users can list and end their own sessions and sign out |
| SR-AUTH-08 | Mail provider is `console` (development only), `disabled` or `brevo`; a mail failure shall not undo account creation (`emailSent: false`) |
| SR-AUTH-09 | An archived or departed user cannot sign in. CLI `archive-departed-users` archives them; `provision-initial-pm` creates only the first PM |

### 3.2 Directory (`/directory`)
| ID | Requirement |
| --- | --- |
| SR-DIR-01 | Active user list with filters `q` (name or ID, never email), position, resource, skill, and paging (default 5, maximum 50) |
| SR-DIR-02 | Edit user by the managing PM only; a future departure date returns an archived user to the active list |
| SR-DIR-03 | Feedback is stored as new versions, maximum 5,000 characters; concurrent change is refused |
| SR-DIR-04 | Archive requires reason and note; activate requires a future departure date when the old one passed; nothing is deleted; both are written to history with `[System] ` |
| SR-DIR-05 | Teams: name up to 100 characters, unique; only the team's PM renames or deletes; a linked team cannot be deleted |
| SR-DIR-06 | Own profile: users change name and bio; photo JPG, PNG or WebP up to 60 KB. PMs have the same for their own profile |
| SR-DIR-07 | Peer list for kudos: same resource type, active, excluding self; only ID and name |
| SR-DIR-08 | Export returns rows; the web builds the XLSX. Header search covers active and archived users |

### 3.3 Dashboard (`/dashboard`)
| ID | Requirement |
| --- | --- |
| SR-DASH-01 | Dashboard routes are read-only |
| SR-DASH-02 | PM figures cover managed users; the sector growth chart covers the whole workspace |
| SR-DASH-03 | Sector snapshots are written at start-up and every 6 hours for the current month only |
| SR-DASH-04 | User summaries accept 1–50 IDs |

### 3.4 Notifications (`/notifications`)
| ID | Requirement |
| --- | --- |
| SR-NOTI-01 | A notice belongs to exactly one PM or one user and is written in the same transaction as the change it reports |
| SR-NOTI-02 | Category shall be one of `NOTIFICATION_TYPES` valid for the audience |
| SR-NOTI-03 | A PM can switch groups off (default on); "Account security" cannot be switched off. Switching off hides, it does not delete |

### 3.5 Skill assessment (`/assessment`)
| ID | Requirement |
| --- | --- |
| SR-ASM-01 | One initial assessment per account. States: IN_PROGRESS, SUBMITTED, PENDING_CONFIGURATION, READY_TO_START |
| SR-ASM-02 | PM sets duration 1–180 minutes and total marks 1–1000 |
| SR-ASM-03 | Questions are generated by AI, validated (four options with exactly one correct for MCQ; written criteria add up to marks) and categorised Theory, Analysis, Problem solving, Pseudocode |
| SR-ASM-04 | Answers: option for MCQ, text up to 20,000 characters for written; refused after the time ends or after submission |
| SR-ASM-05 | Proctoring events are recorded per question |
| SR-ASM-06 | Grading, skill analysis and course recommendations are validated before saving; failures can be retried |
| SR-ASM-07 | A retake needs a graded previous assessment and PM approval |
| SR-ASM-08 | AI request routes are rate limited per account and instance (question intake 5 per minute) |
| SR-ASM-09 | A worker (`assessment:worker`) submits expired attempts; without it they stay open until a submit call |

### 3.6 Courses (`/courses`)
| ID | Requirement |
| --- | --- |
| SR-CRS-01 | PM creates or AI-generates courses with modules, lessons and videos; title and slug unique |
| SR-CRS-02 | Generation: 3 per PM per hour; one generation per course at a time; requires AI configuration |
| SR-CRS-03 | PM assigns and removes users; archived users cannot be assigned; due date is a real day not in the past |
| SR-CRS-04 | Lesson files are kept in Supabase storage |

### 3.7 Learning (`/learning`)
| ID | Requirement |
| --- | --- |
| SR-LRN-01 | Users see only assigned courses, modules and lessons |
| SR-LRN-02 | Topic states: Not started, Self done, Skipped, Mastered; a mastered topic cannot change |
| SR-LRN-03 | Lesson completion and topic changes write completion events |
| SR-LRN-04 | Lesson quiz: 15 single-choice questions (8 theoretical, 7 analytical), 1 mark each, one open attempt at a time, attempt limit enforced |
| SR-LRN-05 | PM reads a learner's roadmap and progress |
| SR-LRN-06 | Assignments: draft, generate, approve, reject (reason), revision, publish, submit, evaluate, grade; flag-gated; in-memory store (gap G6) |
| SR-LRN-07 | Module quizzes: generate, preview, attempt, submit; flag-gated; in-memory gateway (gap G6) |

### 3.8 Sprint (`/sprint`, `/pm/sprint`)
| ID | Requirement |
| --- | --- |
| SR-SPR-01 | A task has date, title, description, category (SBU or LND), hours, blocker, done flag; category and owner must match, owner active |
| SR-SPR-02 | Tasks can be carried forward; deletion is soft |
| SR-SPR-03 | One submission per user per day; on time before the workspace cut-off (default 10:00) |
| SR-SPR-04 | On-time submission awards XP through growth-core in the same transaction |
| SR-SPR-05 | Task owner verification: Pending, Verified, Not confirmed; a decision is made once; the no-reply check (24 hours) exists but is not scheduled (gap G9) |
| SR-SPR-06 | Team sheet: weeks start Monday; columns Yesterday, Hours, Today, Blockers, Plan; versioned cells; stale edit gives `CELL_CONFLICT`; XLSX export |
| SR-SPR-07 | PM reports: daily, weekly, biweekly, monthly, with the source of each figure |
| SR-SPR-08 | Archived users cannot write |

### 3.9 Attendance and leave (`/attendance`, `/leave`, `/reconciliation`)
| ID | Requirement |
| --- | --- |
| SR-ATT-01 | Day status is computed by one function in this order: Weekend; Holiday; Out of period; record (Manual, Office trip, Entry unknown, Present); approved Leave; In progress (today, office); WFH (online user); Not synced; Absent. Absent is never stored; future days are not returned |
| SR-ATT-02 | A query range is at most 62 days; late threshold 09:30 |
| SR-ATT-03 | Manual entry by PM: not future, weekend, holiday or outside training period; no duplicate record |
| SR-ATT-04 | Leave: types Personal, Annual, Other approved; reason 1–1000 characters; no overlap with pending or approved; decided once with a note of 1–500 characters |
| SR-ATT-05 | Reconciliation: one or more past dates, no duplicates, no date already open; resolved once |
| SR-ATT-06 | ERP client is chosen by `ERP_PROVIDER`; the dummy client is refused in production; the HTTP client is not implemented (gap G3) |

### 3.10 Reports (`/pm/reports`, `/me/reports`)
| ID | Requirement |
| --- | --- |
| SR-REP-01 | Period types Weekly, Biweekly, Monthly, Full; end not before start; within the training period |
| SR-REP-02 | Exactly seven sections; each line carries evidence; missing data shows "Data unavailable for this period" |
| SR-REP-03 | Saved versions are numbered; publishing makes a version visible to the user; drafts are never visible |
| SR-REP-04 | Only the managing PM works on a user's reports |
| SR-REP-05 | PDF metadata and mail deliveries with attempts are recorded; accepted deliveries cannot be retried; provider is a stub (gap G4) |

### 3.11 Gamification (growth-core)
| ID | Requirement |
| --- | --- |
| SR-XP-01 | XP ledger is append-only and unique per workspace and key; only Awarded XP counts |
| SR-XP-02 | PM decisions (award, hold, reject, reverse) need a reason, are serialised per user, never go below 0 |
| SR-XP-03 | Default rules: verified module 10 (daily cap 30), on-time sprint 20, final assessment 40, kudos 5 |
| SR-XP-04 | Levels are saved as one set; level-up notice only for earned XP |
| SR-XP-05 | Streak counts consecutive working days with on-time sprint; weekend, leave, holiday and freeze neither count nor break; nightly refresh is not scheduled |
| SR-XP-06 | Badges are Special (PM, with evidence) or Behavioral (rule); revoke needs a reason and is permanent |
| SR-XP-07 | Lists are cursor paged (20 default, 100 maximum) |

### 3.12 Engagement (kudos, quests, leaderboard)
| ID | Requirement |
| --- | --- |
| SR-ENG-01 | Kudos only between active users of the same resource type; 3 per week, 7-day cooldown, weekly received cap 15 XP rule; mutual exchange in a week is flagged and held |
| SR-ENG-02 | The sender receives only the kudos ID |
| SR-ENG-03 | PM creates quests, records progress, verifies; reward paid once |
| SR-ENG-04 | Leaderboard ranks Awarded XP within the PM group; ties share rank; hidden users appear anonymously to peers |

### 3.13 Policy (`/policy`)
| ID | Requirement |
| --- | --- |
| SR-POL-01 | Upload must start with `%PDF-`; default limits 10 MB, 100 pages, 20 seconds parse time |
| SR-POL-02 | Encrypted, damaged or text-less PDFs are refused |
| SR-POL-03 | States Draft, Active, Archived; exactly one Active per workspace (database index); versions never reused or deleted |
| SR-POL-04 | Content is plain structured text, rendered as text, never as HTML |

### 3.14 Final Assessment (`/pm/ai-assessment`, `/me/final-assessments`)
| ID | Requirement |
| --- | --- |
| SR-FA-01 | PM acts only on users they manage and who are not archived |
| SR-FA-02 | Questions come from the period's sprint tasks (up to 40) and courses; nothing is saved before assignment; 5 generation requests per PM per minute |
| SR-FA-03 | Question count: weekly 3–8, monthly 6–15 (base 3 or 6 plus one per three work items); at most 20 per request. Types: MCQ, Theory, Pseudocode, Hands-on, Case study, FDE, Deep domain |
| SR-FA-04 | Duration 5–240 minutes; optional PM instruction up to 1,000 characters |
| SR-FA-05 | One unfinished assessment per user (service check; database index pending, gap G12) |
| SR-FA-06 | States Assigned, In progress, Submitted. The clock starts at Start; answers autosave about every 8 seconds under a row lock; nothing is accepted after the deadline |
| SR-FA-07 | The first write after the deadline, or the PM's close action, hands in; a read never changes data |
| SR-FA-08 | Correct options and expected points are never sent to the user |
| SR-FA-09 | Events: Away, Question copy, Answer paste; at most 200 stored per assessment; 900 per user per minute |
| SR-FA-10 | MCQ is marked in code, other types by AI; score 70 or more is Ready for Industry; a failed report can be regenerated |
| SR-FA-11 | Only a not-started assessment can be taken back (it is deleted) |
| SR-FA-12 | Sent to the AI: total experience, course titles as topics, sprint task titles, shortened descriptions and blockers, completion, course and lesson titles and skills, the PM instruction, and for grading the questions, expected points and written answers. Name, ID and email are not sent |

### 3.15 Platform
| ID | Requirement |
| --- | --- |
| SR-PLT-01 | `GET /health/live` and `GET /health/ready` report service health |
| SR-PLT-03 | The `catalog` and `outbox` modules expose no HTTP routes; course routes are in `course` |
| SR-PLT-02 | State and its event are saved in one transaction in the outbox; no general consumer exists (gap G5) |

## 4. External interfaces

| Interface | Use | Without configuration |
| --- | --- | --- |
| OpenRouter | Assessment, courses, assignment generation, Final Assessment | Feature answers with an "unavailable" or "not set up" error, or uses a mock for assignments |
| YouTube Data API | Course videos | "YouTube is not configured" |
| Supabase storage | Lesson files | "File storage is not configured" |
| Brevo | Account and reset email | Not sent |
| ERP | Attendance | Dummy data outside production |
| Teams | Meeting attendance | Not integrated |

## 5. Non-functional requirements

| ID | Area | Requirement and status |
| --- | --- | --- |
| NFR-01 | Security | Passwords hashed; JWT secrets at least 32 characters; secrets never in the web bundle or repository; logs carry no credentials, private answers or leave reasons |
| NFR-02 | Security (pending) | Move tokens to `httpOnly`, `Secure`, `SameSite` cookies before staging (gap G2) |
| NFR-03 | Privacy | Role, ownership and workspace checks on every route; correct answers and drafts hidden from users |
| NFR-04 | Integrity | Transactions, unique keys, row or per-user locks and version checks for concurrent change |
| NFR-05 | Performance | Local load test (7 December 2026, 4 users, one laptop): thresholds held up to 100 virtual users, failed at 250 with no errors. Production target: **not defined** |
| NFR-06 | Availability, retention, recovery | **Not defined** |
| NFR-07 | Accessibility, browser support | **Not defined** |
| NFR-08 | Maintainability | TypeScript, lint, type check, unit tests and build in CI; migrations reviewed |
| NFR-09 | Deployment | Local (Docker PostgreSQL port 5433), CI, shared development database migrated by the approved "Migrate Neon dev" workflow; staging and production not set up |
| NFR-10 | Known limit | Several rate limits are in memory per instance; PDF parsing runs on the main thread |

## 6. Verification

Unit tests (Vitest) sit beside the services; database end-to-end tests are in `apps/api/test` and run in CI; load tests in `load-tests/k6`. A requirement-to-test traceability matrix does not exist and should be produced before formal acceptance.

## Appendix A. API routes (generated from the controllers, 221 routes)

"Signed in" means no role decorator was found on the route; the service may still restrict it.


### platform

| Method | Path | Who |
| --- | --- | --- |
| GET | `/` | Public |
| GET | `/health/live` | Public |
| GET | `/health/ready` | Public |

### ai-assessment

| Method | Path | Who |
| --- | --- | --- |
| POST | `/pm/ai-assessment/questions` | PM |
| POST | `/pm/ai-assessment/assessments` | PM |
| GET | `/pm/ai-assessment/assessments` | PM |
| GET | `/pm/ai-assessment/assessments/:id` | PM |
| POST | `/pm/ai-assessment/assessments/:id/report` | PM |
| POST | `/pm/ai-assessment/assessments/:id/close` | PM |
| DELETE | `/pm/ai-assessment/assessments/:id` | PM |
| GET | `/me/final-assessments` | User |
| GET | `/me/final-assessments/:id` | User |
| POST | `/me/final-assessments/:id/start` | User |
| PUT | `/me/final-assessments/:id/answers` | User |
| POST | `/me/final-assessments/:id/events` | User |
| POST | `/me/final-assessments/:id/submit` | User |

### assessment

| Method | Path | Who |
| --- | --- | --- |
| GET | `/assessment/current` | User |
| GET | `/assessment/intake/form` | User |
| GET | `/assessment/notifications` | User, PM |
| GET | `/assessment/users/:userId/submitted-attempts` | PM |
| GET | `/assessment/intakes/:id` | PM |
| PATCH | `/assessment/intakes/:id/configuration` | PM |
| POST | `/assessment/intake/questions` | User |
| POST | `/assessment/intake` | User |
| GET | `/assessment/intakes/:id/question-set` | User |
| POST | `/assessment/intakes/:id/start` | User |
| GET | `/assessment/intakes/:id/timer` | User |
| POST | `/assessment/intakes/:id/question-set` | User |
| GET | `/assessment/intakes/:id/proctoring` | User, PM |
| POST | `/assessment/intakes/:id/proctoring` | User |
| POST | `/assessment/intakes/:id/submit` | User |
| GET | `/assessment/intakes/:id/answers` | User |
| PUT | `/assessment/intakes/:id/answers/:questionId` | User |
| DELETE | `/assessment/intakes/:id/answers/:questionId` | User |
| POST | `/assessment/intakes/:id/skill-analysis` | User, PM |
| GET | `/assessment/intakes/:id/skill-analysis` | User, PM |
| GET | `/assessment/intakes/:id/skill-results` | User, PM |
| POST | `/assessment/intakes/:id/grade` | User |
| GET | `/assessment/intakes/:id/grade` | User |
| POST | `/assessment/intakes/:id/recommendations` | User, PM |
| GET | `/assessment/intakes/:id/recommendations` | User, PM |
| GET | `/assessment/intakes/:id/latest-result` | User, PM |
| GET | `/assessment/retakes` | User, PM |
| PUT | `/assessment/intakes/:id/retake-intake` | User |
| POST | `/assessment/intakes/:id/retake` | User |
| PATCH | `/assessment/retakes/:id` | PM |
| GET | `/assessment/intakes/:id/submitted-answers` | User, PM |
| GET | `/assessment/users/:userId/skill-profile` | PM |

### attendance

| Method | Path | Who |
| --- | --- | --- |
| GET | `/attendance/erp` | PM, User |
| POST | `/leave` | User |
| GET | `/leave/mine` | User |
| GET | `/leave` | PM |
| PATCH | `/leave/:id/decision` | PM |
| POST | `/attendance/manual` | PM |
| GET | `/attendance/meetings` | PM, User |
| POST | `/reconciliation` | User |
| GET | `/reconciliation/mine` | User |
| GET | `/reconciliation` | PM |
| PATCH | `/reconciliation/:id/resolve` | PM |

### course

| Method | Path | Who |
| --- | --- | --- |
| GET | `/courses` | Signed in |
| POST | `/courses` | PM |
| POST | `/courses/generate` | PM |
| GET | `/courses/lessons/:lessonId` | Signed in |
| GET | `/courses/slug/:slug` | Signed in |
| GET | `/courses/assigned/ids` | User |
| GET | `/courses/:id/assignments` | PM |
| POST | `/courses/:id/assignments` | PM |
| DELETE | `/courses/:id/assignments/:userId` | PM |
| GET | `/courses/:id` | Signed in |

### dashboard

| Method | Path | Who |
| --- | --- | --- |
| GET | `/dashboard/pm` | PM |
| GET | `/dashboard/pm/user-summaries` | PM |
| GET | `/dashboard/me` | User |

### directory

| Method | Path | Who |
| --- | --- | --- |
| GET | `/directory/archive` | PM |
| GET | `/directory/users` | PM |
| GET | `/directory/export/users` | PM |
| POST | `/directory/users/:userId/feedback` | PM |
| GET | `/directory/me` | User |
| PUT | `/directory/me` | User |
| PUT | `/directory/me/photo` | User |
| DELETE | `/directory/me/photo` | User |
| GET | `/directory/pm-me` | PM |
| PUT | `/directory/pm-me` | PM |
| PUT | `/directory/pm-me/photo` | PM |
| DELETE | `/directory/pm-me/photo` | PM |
| GET | `/directory/peers` | User |
| GET | `/directory/search` | PM |
| GET | `/directory/skills` | PM |
| GET | `/directory/teams` | PM |
| POST | `/directory/teams` | PM |
| DELETE | `/directory/teams/:id` | PM |
| PATCH | `/directory/teams/:id` | PM |
| POST | `/directory/users/:userId/activate` | PM |
| POST | `/directory/users/:userId/archive` | PM |
| PUT | `/directory/users/:userId` | PM |
| GET | `/directory/users/:userId` | PM |

### engagement

| Method | Path | Who |
| --- | --- | --- |
| POST | `/kudos` | User |
| GET | `/me/kudos-limits` | User |
| GET | `/kudos` | Signed in |
| GET | `/leaderboard` | Signed in |
| GET | `/me/leaderboard-standing` | User |
| GET | `/me/leaderboard-preference` | User |
| PUT | `/me/leaderboard-preference` | User |
| POST | `/pm/quests` | PM |
| POST | `/pm/quests/:id/progress` | PM |
| POST | `/pm/quests/:id/verify` | PM |
| GET | `/quests` | Signed in |
| GET | `/me/quest-progress` | User |
| GET | `/pm/quest-progress` | PM |

### growth-core

| Method | Path | Who |
| --- | --- | --- |
| GET | `/pm/xp-rules` | PM |
| PUT | `/pm/xp-rules` | PM |
| GET | `/levels` | Signed in |
| PUT | `/pm/levels` | PM |
| GET | `/badges` | Signed in |
| POST | `/pm/streak-freezes` | PM |
| GET | `/pm/streak-freezes` | PM |
| GET | `/me/streak-freezes` | User |
| POST | `/pm/badges` | PM |
| POST | `/pm/badges/:id/retire` | PM |
| GET | `/pm/badges/:id/awards` | PM |
| POST | `/pm/badges/:id/awards` | PM |
| POST | `/pm/badge-awards/:id/revoke` | PM |
| POST | `/pm/xp-events/:id/decision` | PM |
| POST | `/pm/xp-adjustments` | PM |
| GET | `/pm/xp-events` | PM |
| GET | `/pm/growth-summary` | PM |
| GET | `/pm/users/:id/growth` | PM |
| GET | `/me/growth` | User |
| GET | `/me/growth/insights` | User |
| GET | `/me/xp-events` | User |

### identity

| Method | Path | Who |
| --- | --- | --- |
| POST | `/auth/login` | Public |
| POST | `/auth/refresh` | Public |
| POST | `/auth/password/forgot` | Public |
| POST | `/auth/password/reset` | Public |
| POST | `/auth/accounts/pms` | PM |
| POST | `/auth/accounts/trainees` | PM |
| POST | `/auth/logout` | Signed in |
| GET | `/auth/me` | Signed in |
| POST | `/auth/password/change` | Signed in |
| GET | `/auth/sessions` | Signed in |
| DELETE | `/auth/sessions/:sessionId` | Signed in |

### learning

| Method | Path | Who |
| --- | --- | --- |
| GET | `/learning/assignments` | PM |
| GET | `/learning/assignments/:assignmentId` | PM |
| POST | `/learning/assignments` | PM |
| POST | `/learning/assignments/:assignmentId/generate` | PM |
| POST | `/learning/assignments/:assignmentId/approve` | PM |
| POST | `/learning/assignments/:assignmentId/reject` | PM |
| POST | `/learning/assignments/:assignmentId/revision` | PM |
| POST | `/learning/assignments/:assignmentId/publish` | PM |
| POST | `/learning/submissions/:submissionId/evaluate` | PM |
| GET | `/learning/submissions/:submissionId/evaluations` | PM |
| POST | `/learning/submissions/:submissionId/grade` | PM |
| GET | `/learning/my/assignments` | User |
| GET | `/learning/my/assignments/:assignmentId` | User |
| POST | `/learning/my/assignments/:assignmentId/submissions` | User |
| GET | `/learning/my/assignments/:assignmentId/submissions` | User |
| GET | `/learning/roadmap` | User |
| GET | `/learning/roadmap/:courseId` | User |
| GET | `/learning/roadmap/:courseId/topics/:moduleId` | User |
| GET | `/learning/roadmap/:courseId/lessons/:lessonId` | User |
| PUT | `/learning/topics/:moduleId/state` | User |
| POST | `/learning/lessons/:lessonId/complete` | User |
| GET | `/learning/lesson-quizzes/:lessonId` | User |
| POST | `/learning/lesson-quizzes/:lessonId/attempts` | User |
| POST | `/learning/lesson-quizzes/attempts/:attemptId/submit` | User |
| GET | `/learning/lesson-quizzes/attempts/:attemptId` | User |
| GET | `/learning/users/:userId/roadmap` | PM |
| GET | `/learning/users/:userId/progress` | PM |
| GET | `/learning/progress/assignments` | User |
| POST | `/learning/quizzes/generate` | PM |
| POST | `/learning/quizzes/preview` | PM |
| POST | `/learning/quizzes/lessons/:lessonId` | PM |
| GET | `/learning/quiz/modules/:moduleId` | User |
| POST | `/learning/quiz/modules/:moduleId/attempts` | User |
| POST | `/learning/quiz/attempts/:attemptId/submit` | User |
| GET | `/learning/quiz/attempts/:attemptId` | User |

### notifications

| Method | Path | Who |
| --- | --- | --- |
| GET | `/notifications/preferences` | PM |
| PUT | `/notifications/preferences` | PM |
| GET | `/notifications` | PM, User |
| GET | `/notifications/unread-count` | PM, User |
| PATCH | `/notifications/read-all` | PM, User |
| PATCH | `/notifications/:id/read` | PM, User |

### policy

| Method | Path | Who |
| --- | --- | --- |
| GET | `/policy` | PM, User |
| POST | `/policy/drafts` | PM |
| GET | `/policy/drafts/:id` | PM |
| PATCH | `/policy/drafts/:id` | PM |
| POST | `/policy/drafts/:id/publish` | PM |
| GET | `/policy/versions` | PM |
| POST | `/policy/versions/:id/activate` | PM |
| GET | `/policy/versions/:id/file` | PM |

### reports

| Method | Path | Who |
| --- | --- | --- |
| GET | `/pm/reports` | PM |
| POST | `/pm/reports/prepare` | PM |
| POST | `/pm/reports/:id/versions` | PM |
| GET | `/pm/reports/:id/versions/:versionId` | PM |
| POST | `/pm/reports/:id/publish` | PM |
| POST | `/pm/reports/:id/versions/:versionId/pdf` | PM |
| GET | `/pm/reports/:id/emails` | PM |
| POST | `/pm/reports/:id/emails` | PM |
| POST | `/pm/reports/:id/emails/:deliveryId/retry` | PM |
| GET | `/me/reports` | User |
| GET | `/me/reports/live` | User |
| GET | `/me/reports/:versionId` | User |

### sprint

| Method | Path | Who |
| --- | --- | --- |
| GET | `/pm/sprint/reports` | PM |
| GET | `/pm/sprint/weeks` | PM |
| POST | `/pm/sprint/weeks` | PM |
| GET | `/pm/sprint/weeks/:id/sheet` | PM |
| PUT | `/pm/sprint/cells` | PM |
| GET | `/pm/sprint/weeks/:id/export` | PM |
| POST | `/pm/sprint/tasks/:id/owner-reply` | PM |
| GET | `/pm/sprint/users/:userId/summary` | PM |
| GET | `/pm/sprint/users/:userId/history` | PM |
| GET | `/pm/sprint/users/:userId/board` | PM |
| GET | `/sprint/task-owners` | User |
| GET | `/sprint/board` | User |
| POST | `/sprint/tasks` | User |
| PATCH | `/sprint/tasks/:id` | User |
| DELETE | `/sprint/tasks/:id` | User |
| POST | `/sprint/carry-forward` | User |
| POST | `/sprint/submit` | User |
| GET | `/sprint/summary` | User |
| GET | `/sprint/history` | User |
| GET | `/sprint/meeting` | User |

## Appendix B. Data model (generated from `schema.prisma`)

83 tables. Relation fields, `id`, `createdAt` and `updatedAt` are left out.

| Table | Fields |
| --- | --- |
| Workspace | name, slug |
| Pm | pmId, workspaceId, email, name, mustChangePassword, emailVerified, photoPath, bio |
| User | userId, workspaceId, email, name, mustChangePassword, emailVerified, photoPath, bio, resource, pmId, position, customPosition, attendanceMode, onboardDate, departureDate, skillAssessmentMinutes, skillAssessmentMarks, archivedAt |
| Credential | workspaceId, pmId, userId, passwordHash, passwordChangedAt |
| AuthToken | workspaceId, pmId, userId, type, tokenHash, expiresAt, usedAt |
| Session | workspaceId, pmId, userId, tokenHash, device, remembered, expiresAt, lastSeenAt, endedAt |
| Notification | workspaceId, pmId, userId, category, title, message, link, retakeRequestId, readAt |
| NotificationPreference | workspaceId, pmId, userId, category, enabled |
| OutboxEvent | workspaceId, type, payload, status, attempts, lastError, availableAt, processedAt |
| Integration | workspaceId, key, name, status, lastSyncAt |
| UserSkill | workspaceId, userId, skillId |
| Team | workspaceId, name, pmId, archivedAt |
| Membership | workspaceId, teamId, userId, leftAt |
| FeedbackVersion | workspaceId, userId, authorId, version, text |
| Skill | workspaceId, name, isActive |
| QuestionSet | workspaceId, courseId, moduleId, type, title, durationMin, attemptLimit, source, contentVersion, approvedById, approvedAt |
| Rubric | workspaceId, questionSetId, version, text |
| Question | workspaceId, questionSetId, skillId, level, type, text, order, isActive |
| QuestionOption | workspaceId, questionId, order, text, isCorrect |
| ExpertiseVersion | workspaceId, userId, version, retakeRequestId, joiningRole, experience, confidence, improvements, goals, intake, questionsGeneratedAt, status, startedAt, submittedAt, level, score, total, analysis, analysedAt, recommendationsGeneratedAt, durationMin, totalMarks, marksObtained, endReason |
| ExpertiseQuestion | expertiseVersionId, questionId, position, category, topic, marks, estimatedMinutes, rubric |
| ProctoringViolation | workspaceId, expertiseVersionId, eventId, questionId, rule, occurredAt |
| ExpertiseTechnologyResult | workspaceId, expertiseVersionId, skillId, correct, total, skipped, status, priority |
| ExpertiseAnswer | workspaceId, expertiseVersionId, skillId, questionId, selectedOptionId, answerText, correct, marksAwarded, criterionGrades, skipped |
| Attempt | workspaceId, userId, questionSetId, attemptNo, objectiveScore, objectiveTotal, finalScore, status, submitReason, mastered, finalisedById, finalisedAt, startedAt, submittedAt |
| IntegrityEvent | workspaceId, attemptId, type, occurredAt |
| Response | workspaceId, attemptId, questionId, selectedOptionId, answerText, isCorrect, aiScore, aiRationale, pmScore |
| Appeal | workspaceId, attemptId, userId, reason, status, resolvedById, resolvedAt |
| Recommendation | workspaceId, userId, courseId, expertiseVersionId, proposedTitle, proposedSkill, reason, priority, status, approvedById, approvedAt |
| RetakeRequest | workspaceId, userId, status, decidedById, decidedAt, minutes, totalMarks |
| SectorSnapshot | workspaceId, month, sector, avgScore |
| Course | workspaceId, title, slug, track, description, targetSkills, isApproved, approvedById, approvedAt, createdById |
| CourseModule | workspaceId, courseId, title, description, order, videos |
| ModulePrerequisite | workspaceId, moduleId, prerequisiteId |
| LessonContent | workspaceId, moduleId, title, order, videoUrl, filePath, codeExamples, references |
| CourseAssignment | workspaceId, courseId, userId, assignedById, source, dueDate, assignedAt |
| CourseRequest | workspaceId, userId, courseId, reason, status, reviewedById, reviewedAt |
| LearnerTopicState | workspaceId, userId, moduleId, state |
| LessonProgress | workspaceId, userId, lessonId, completedAt, videoCompletedAt |
| CompletionEvent | workspaceId, userId, type, moduleId, lessonId, attemptId, occurredAt |
| LessonQuiz | workspaceId, lessonId, contentHash, totalQuestions, theoreticalCount, analyticalCount, generatedAt |
| LessonQuizQuestion | workspaceId, quizId, position, type, text, explanation, marks |
| LessonQuizOption | workspaceId, questionId, label, text, isCorrect |
| LessonQuizAttempt | workspaceId, quizId, userId, attemptNo, status, score, totalMarks, startedAt, submittedAt |
| LessonQuizResponse | workspaceId, attemptId, questionId, selectedOptionId, isCorrect, marksAwarded |
| TaskOwner | workspaceId, name, kind, email, isActive |
| SprintTask | workspaceId, userId, date, title, description, category, plannedHours, actualHours, blocker, done, carriedFromId, ownerId, verification, ownerRequestedAt, ownerRepliedAt, ownerReplyById, pendingAlertSentAt, deletedAt |
| SprintSubmission | workspaceId, userId, date, submittedAt, onTime |
| SprintWeek | workspaceId, teamId, weekStart |
| DsSheetCell | workspaceId, weekId, userId, date, column, value, version, authorPmId, authorUserId, updatedByPmId, updatedByUserId |
| DsSheetCellVersion | workspaceId, cellId, version, value, editedByPmId, editedByUserId, editedAt |
| DsMeeting | workspaceId, title, teamId, scheduledAt, teamsLink, createdById, source, externalId |
| IdentityMapping | workspaceId, userId, kind, externalId, mappedById |
| Attendance | workspaceId, userId, date, entryTime, exitTime, hours, lateMinutes, isOfficeTrip, source, enteredById, syncedAt |
| MeetingAttendance | workspaceId, userId, teamsIdentity, meeting, scheduledStart, firstJoinAt, durationMinutes, lateMinutes, status |
| MeetingInterval | workspaceId, meetingAttendanceId, joinedAt, leftAt |
| SyncRun | workspaceId, integrationKey, status, startedAt, finishedAt, recordsSynced, error |
| PublicHoliday | workspaceId, date, name, syncedAt |
| LeaveRequest | workspaceId, userId, startDate, endDate, type, reason, status |
| LeaveDecision | workspaceId, leaveRequestId, decidedById, outcome, note, decidedAt |
| ReconciliationRequest | workspaceId, userId, reason, status, resolvedById, resolvedAt |
| ReconciliationDate | workspaceId, requestId, date |
| Report | workspaceId, userId, periodType, periodStart, periodEnd, sections |
| ReportVersion | workspaceId, reportId, version, sections, note, savedById, savedAt, publishedById, publishedAt |
| ReportFile | workspaceId, versionId, filePath, generatedById, generatedAt |
| MailDelivery | workspaceId, purpose, reportId, reportVersionId, sprintTaskId, recipient, subject, status, attempts |
| MailAttempt | workspaceId, deliveryId, attemptNo, status, error, attemptedAt |
| XpRule | workspaceId, verifiedModule, verifiedModuleDailyCap, onTimeSprint, finalAssessment, kudos, kudosSendLimitPerWeek, kudosCooldownDays, kudosReceivedCapPerWeek, streakMilestone, streakMilestoneDays, pmReviewMultiplier, engagementDropAlertPct, sprintCutoff, updatedById |
| Level | workspaceId, name, minXp, retiredAt |
| XpEvent | workspaceId, userId, source, amount, status, key, evidence, reason, flag, occurredOn, kudosId, questId, attemptId |
| XpReview | workspaceId, xpEventId, reviewerId, fromStatus, toStatus, reason, reviewedAt |
| Streak | workspaceId, userId, current, longest, lastSubmissionDate |
| StreakFreeze | workspaceId, userId, date, source, reason, grantedById |
| Badge | workspaceId, name, icon, kind, criteria, ruleType, threshold, createdById, retiredAt, retiredById |
| BadgeAward | workspaceId, badgeId, userId, source, evidence, attemptId, projectUrl, projectReviewed, awardedById, revokedById, revokeReason, awardedAt, revokedAt |
| Quest | workspaceId, name, description, target, reward, startDate, endDate, createdById |
| QuestProgress | workspaceId, questId, userId, count, verifiedById, verifiedAt |
| LeaderboardPreference | workspaceId, userId, hidden |
| Kudos | workspaceId, fromUserId, toUserId, category, message, sentOn, suspicious |
| PolicyVersion | workspaceId, version, title, status, content, originalFileName, mimeType, sizeBytes, pageCount, uploadedById, publishedById, publishedAt |
| PolicyFile | workspaceId, versionId, sha256, data |
| FinalAssessment | workspaceId, userId, createdById, period, periodStart, periodEnd, assessmentDate, durationMin, setup, questions, answers, status, startedAt, submittedAt, submitReason, report |
| FinalAssessmentEvent | workspaceId, assessmentId, userId, eventId, rule, questionId, occurredAt |

### Enumerations

| Enum | Values |
| --- | --- |
| AuthTokenType | EMAIL_VERIFICATION, PASSWORD_RESET |
| OutboxStatus | PENDING, PROCESSING, DONE, FAILED |
| IntegrationKey | ERP, TEAMS, YOUTUBE, AI, EMAIL, ROADMAP |
| IntegrationStatus | DISCONNECTED, AUTHORIZATION_REQUIRED, FAILED_RETRY_AVAILABLE, STALE_CACHED_DATA, CONNECTED |
| Position | FRONTEND, BACKEND, FULLSTACK, QA, OTHER |
| AttendanceMode | PHYSICAL, ONLINE |
| UserResource | TRAINEE, CENTRAL_RND, INDUSTRIAL_ATTACHMENT, SBU |
| SkillStatus | STRONG, DEVELOPING, NEEDS_REVISION, NOT_ASSESSED |
| Priority | HIGH, MEDIUM, LOW |
| QuestionLevel | BEGINNER, INTERMEDIATE, ADVANCED |
| QuestionType | MCQ, SHORT |
| QuestionSetType | SUBTOPIC, FULL_TOPIC, COURSE_FINAL |
| QuestionSetSource | AI_DRAFT, APPROVED_POOL |
| AttemptStatus | PROVISIONAL, FINAL, PENDING_OFFLINE |
| SubmitReason | SUBMITTED, TIME_UP, TAB_HIDDEN, OFFLINE |
| IntegrityEventType | TAB_HIDDEN, COPY_BLOCKED, CONTEXT_MENU_BLOCKED, OFFLINE |
| ProctorRule | AWAY, QUESTION_COPY, ANSWER_PASTE, TAB_HIDDEN, FULLSCREEN_EXIT, COPY_PASTE, RIGHT_CLICK, PAGE_RELOAD, WINDOW_BLUR, COPY, CUT, PASTE |
| QuizEndReason | SUBMITTED, TIME_UP, VIOLATIONS |
| AppealStatus | OPEN, RESOLVED |
| RecommendationStatus | SUGGESTED, APPROVED |
| RetakeStatus | PENDING, APPROVED, REJECTED, USED |
| Sector | FRONTEND, BACKEND, FULLSTACK, SQA |
| ExpertiseStatus | IN_PROGRESS, SUBMITTED, PENDING_CONFIGURATION, READY_TO_START |
| ExpertiseQuestionCategory | THEORY, ANALYSIS, PROBLEM_SOLVING, PSEUDOCODE |
| AssignmentSource | DIRECT, TEAM, REQUEST |
| CourseRequestStatus | PENDING, APPROVED, DECLINED |
| TopicStateValue | NOT_STARTED, SELF_DONE, SKIPPED, MASTERED |
| CompletionEventType | LESSON_COMPLETED, TOPIC_SELF_DONE, TOPIC_SKIPPED, TOPIC_MASTERED |
| LessonQuizQuestionType | THEORETICAL, ANALYTICAL |
| LessonQuizAttemptStatus | IN_PROGRESS, SUBMITTED |
| TaskCategory | SBU, LND |
| TaskVerification | PENDING, VERIFIED, NOT_CONFIRMED |
| SheetColumn | YESTERDAY, HOURS, TODAY, BLOCKERS, PLAN |
| AttendanceSource | ERP, PM_ENTERED |
| IdentityKind | TEAMS, ERP |
| MeetingAttendanceStatus | ATTENDED, REPORT_PENDING, UNMAPPED |
| LeaveType | PERSONAL, ANNUAL, OTHER_APPROVED |
| LeaveStatus | PENDING, APPROVED, DECLINED |
| ReconciliationStatus | OPEN, RESOLVED |
| SyncStatus | RUNNING, SUCCEEDED, FAILED |
| ReportPeriodType | WEEKLY, BIWEEKLY, MONTHLY, FULL |
| MailStatus | QUEUED, ACCEPTED, FAILED |
| MailPurpose | REPORT, TASK_OWNER_APPROVAL |
| XpSource | ON_TIME_SPRINT, VERIFIED_MODULE, FINAL_ASSESSMENT, KUDOS, QUEST, MANUAL_ADJUSTMENT |
| XpStatus | PENDING, AWARDED, HELD, REJECTED, REVERSED |
| FreezeSource | LEAVE, HOLIDAY |
| BadgeKind | BEHAVIORAL, SPECIAL |
| BadgeRuleType | ON_TIME_SPRINT_STREAK, SPRINT_STREAK, KUDOS_DISTINCT_SENDERS, MANUAL |
| BadgeAwardSource | AUTOMATIC, MANUAL |
| KudosCategory | HELPFUL, GREAT_EXPLANATION, TEAMWORK |
| PolicyStatus | DRAFT, ACTIVE, ARCHIVED |
| FinalAssessmentStatus | ASSIGNED, IN_PROGRESS, SUBMITTED |
| FinalAssessmentSubmitReason | MANUAL, TIME_UP |
| FinalAssessmentRule | AWAY, QUESTION_COPY, ANSWER_PASTE |

## Appendix C. Screens (41 web pages)

| Path | For |
| --- | --- |
| `/` | Everyone |
| `/change-password` | Everyone |
| `/forgot-password` | Everyone |
| `/login` | Everyone |
| `/pm/archive` | PM |
| `/pm/assessment` | PM |
| `/pm/assessment/intakes/[id]` | PM |
| `/pm/assignments` | PM |
| `/pm/attendance` | PM |
| `/pm/courses` | PM |
| `/pm/courses/[courseId]` | PM |
| `/pm/courses/[courseId]/lessons/[lessonId]` | PM |
| `/pm/courses/[courseId]/modules/[moduleId]` | PM |
| `/pm/daily-sprints` | PM |
| `/pm/dashboard` | PM |
| `/pm/final-assessment` | PM |
| `/pm/gamification` | PM |
| `/pm/policy` | PM |
| `/pm/quizzes` | PM |
| `/pm/reports` | PM |
| `/pm/settings` | PM |
| `/pm/trainees/[id]` | PM |
| `/pm/users` | PM |
| `/reset-password` | Everyone |
| `/trainee/assignments` | User |
| `/trainee/assignments/[assignmentId]` | User |
| `/trainee/daily-sprint` | User |
| `/trainee/dashboard` | User |
| `/trainee/erp` | User |
| `/trainee/final-assessment` | User |
| `/trainee/gamification` | User |
| `/trainee/onboarding` | User |
| `/trainee/policy` | User |
| `/trainee/profile` | User |
| `/trainee/quizzes/[moduleId]` | User |
| `/trainee/reports` | User |
| `/trainee/roadmap` | User |
| `/trainee/roadmap/[courseId]` | User |
| `/trainee/roadmap/[courseId]/lessons/[lessonId]` | User |
| `/trainee/roadmap/[courseId]/modules/[moduleId]` | User |
| `/trainee/skill-analysis` | User |

## Appendix D. API configuration variables (names only, from `.env.example`)

`PORT`, `WEB_ORIGIN`, `DATABASE_URL`, `DIRECT_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `MAIL_PROVIDER`, `BREVO_API_KEY`, `MAIL_FROM`, `WEB_APP_URL`, `POLICY_MAX_FILE_BYTES`, `POLICY_MAX_PAGES`, `POLICY_PARSE_TIMEOUT_MS`, `YOUTUBE_API_KEY`, `AI_DEV_SMALL`, `AI_SKIP_REFERENCES`, `AI_MODEL`, `SUPABASE_BUCKET_NAME`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `OPENROUTER_API_KEY`, `E05_GENERATION_MODEL`

Web: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_E05_ASSIGNMENTS`, `NEXT_PUBLIC_E05_QUIZZES`.
