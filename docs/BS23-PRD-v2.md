# BS23 Training Workspace — Product Requirements Document (as built)

| Field | Value |
| --- | --- |
| Version | 2.0 (draft) |
| Date | 8 December 2026 |
| Source of truth | Code on `origin/develop`, commit `d7f5121` (code, module READMEs, `docs/architecture.md`, shared contracts) |
| Companion | `BS23-SRS-v2.md` (detailed requirements, every API route, data model, screens) |
| Scope | Only what is built. Partly built or missing items are listed in section 8, not presented as features |
| Verification | The code was read. The application and its tests were **not** run for this document |

## 1. Product summary

BS23 Training Workspace is a web application in which Project Managers (PMs) manage people in training and those people learn, report their daily work and follow their progress. One workspace holds accounts, a people directory, skill assessment, courses, learning, daily sprint, attendance and leave, evaluation reports, gamification, a company policy page and an AI-based Final Assessment.

## 2. Goals

1. Give PMs one place to see people, skills, progress, attendance and reports.
2. Give each user a clear path: assessment, courses, daily sprint, feedback.
3. Show where every figure comes from; keep unavailable data visibly unavailable.
4. Keep business rules on the server, with role, ownership and workspace checks.
5. Use AI for drafting and grading, with a PM deciding what reaches the user.

## 3. Users and access

| Role | Who | Access |
| --- | --- | --- |
| PM | Training manager | Reads every user of the workspace. Changes only the users they manage |
| User | Person in training | Own data only, plus what the product shows to peers (leaderboard, kudos names) |

A user has a **resource type**: Trainee, Central R&D, Industrial Attachment or SBU. All four use the same features. Kudos stay inside one resource type. A user also has a position (Frontend, Backend, Fullstack, QA, Other/custom) and an attendance mode (Physical, Online).

## 4. Features

Priority: **P0** the product does not work without it, **P1** core training value, **P2** supporting.

### 4.1 Accounts and sign-in (P0)
- As a user or PM, I sign in with work email or user ID, optionally staying signed in (30 days instead of 7).
- As a PM, I create PM and user accounts; the new person gets an email with the sign-in details when mail is configured.
- I must change a temporary password before using the product; I can reset a forgotten password and end my own sessions.
- Accepted when: archived users cannot sign in; repeated attempts are rate limited; a reset link expires in 30 minutes.

### 4.2 People directory, teams and archive (P0)
- As a PM, I list, search and filter users, open a profile, edit my users, export user information to Excel.
- As a PM, I create, rename and delete my teams.
- As a PM, I write R&D feedback as new versions; old versions never change.
- As a PM, I archive a user with a reason and note, and bring them back. Departed users are archived by a job.
- As a user or PM, I edit my own name, bio and photo.
- Accepted when: another PM's change to my user is refused; search never matches email; nothing is deleted by archiving.

### 4.3 Dashboards and notifications (P1)
- PM dashboard: figures over managed users, work cards, items needing attention, sector growth chart.
- User dashboard: own courses, assessments and this month's attendance.
- Bell notifications with unread count, mark read, links. A PM can switch notification groups off; account security notices cannot be switched off.

### 4.4 Skill assessment (P1)
- As a user, I answer "About you", then take a timed, proctored test of multiple-choice and written questions generated for me.
- As a PM, I set duration (1–180 minutes) and total marks (1–1000), see results, answers and proctoring events, and approve retake requests.
- The system grades, writes a skill analysis and suggests courses. A skill profile shows per technology results.
- Accepted when: no answer is accepted after the time ends; right options are not shown during the test.

### 4.5 Courses and learning roadmap (P1)
- As a PM, I create a course by hand or generate it with AI, assign it to users with an optional due date, and remove assignments.
- As a user, I see my roadmap, open lessons, mark topics (done or skip), complete lessons and take a lesson quiz.
- As a PM, I see a user's roadmap and progress.
- Accepted when: a user sees only assigned courses; a mastered topic cannot be changed; course generation is limited to 3 per PM per hour.

### 4.6 Practical assignments and module quizzes (P2, behind feature flags, not durable)
Screens and routes exist and are switched on by `NEXT_PUBLIC_E05_ASSIGNMENTS` and `NEXT_PUBLIC_E05_QUIZZES`. Data is kept in memory and evaluation is a stand-in. See section 8.

### 4.7 Daily sprint (P0)
- As a user, I add tasks for the day (category SBU or L&D with a task owner), edit, carry forward and submit them, and see my summary, history and meeting.
- As a PM, I use a weekly team sheet with cell history and conflict detection, export it, and read daily, weekly, biweekly and monthly reports.
- A submission before the cut-off (default 10:00, Asia/Dhaka) is on time and earns XP.
- Accepted when: a day cannot be submitted twice; a stale cell edit is refused as a conflict.

### 4.8 Attendance and leave (P1)
- Users and PMs see day-by-day status: Present, Absent, Leave, WFH, Weekend (Friday, Saturday), Holiday and others.
- Users request leave and ask for corrections; PMs decide with a note, resolve corrections and enter manual attendance.
- Accepted when: a missing ERP sync is never counted as Absent; only approved leave counts.

### 4.9 Evaluation reports (P1)
- As a PM, I prepare a weekly, biweekly, monthly or full-period report with seven sections (skill analysis, courses, proctoring, attendance, gamification, sprint, L&D feedback), save versions, publish, record a PDF and queue email.
- As a user, I see only published reports and a live view of my figures.
- Accepted when: drafts are never visible to the user; a section without data says so.

### 4.10 Gamification and engagement (P2)
- XP ledger with PM review (award, hold, reject, reverse) and manual adjustment, levels, sprint streak with freezes, badges.
- Kudos (default 3 per week, 7-day cooldown per recipient), weekly quests, leaderboard (weekly, monthly, all time) with an option to hide.
- Accepted when: one fact never pays twice; XP never goes below zero; a revoked badge is not awarded again.

### 4.11 Company policy (P2)
- A PM uploads a PDF, reviews the extracted draft, publishes it, and can activate an older version.
- Everyone reads the one active version.

### 4.12 Final Assessment (P1)
- As a PM, I choose one of my users and a week or month; the AI suggests questions from their sprint tasks and courses. I may add an instruction, review questions, change the time (5–240 minutes) and assign.
- As a user, I find it under **My Assessment**, start the timer, answer, and submit. Leaving the page, copying a question and pasting an answer are recorded.
- As a PM, I get a report (score, Ready for Industry at 70 or more, otherwise Need Improvement, gaps, lesson plan, AI-use likelihood marked as not proof) and the event log. The user never sees the verdict.

## 5. Main journeys

1. **Onboarding:** PM creates account → user changes password → "About you" → skill test → PM sets configuration → result and course suggestions.
2. **Daily work:** user adds tasks → submits before cut-off → XP and streak → PM reviews sheet and reports.
3. **Learning:** PM creates and assigns course → user studies and takes quizzes → progress appears on dashboards and reports.
4. **Evaluation:** PM prepares report → saves versions → publishes → user reads it.
5. **Final Assessment:** PM generates and assigns → user takes it → PM reads report.

## 6. Success measures

No numeric targets are defined in the repository. **To be decided by the product owner:** adoption, on-time sprint rate, course completion rate, time to publish a report, availability and response-time targets.

## 7. Out of scope

Native mobile apps, payroll, hiring, running user code, OCR of scanned PDFs, more than one organisation per deployment view.

## 8. Known gaps (not working features today)

| # | Gap | Effect |
| --- | --- | --- |
| G1 | No production or staging hosting is decided; only local and shared development database exist | The product is not live |
| G2 | Login tokens are kept in `localStorage`; the architecture requires `httpOnly` cookies before staging | Security work before release |
| G3 | ERP attendance uses a dummy client; the real HTTP client is not implemented. No Teams meeting sync | Attendance figures are not real |
| G4 | Report email uses a stub provider | Reports are not emailed |
| G5 | Sprint task-owner approval mail and sprint notices are written to the outbox and nothing consumes it | Owners get no email; those notices do not arrive |
| G6 | Practical assignments and module quizzes keep data in memory; assignment evaluation is a mock | Data is lost on restart |
| G7 | Course requests have tables and a notification type but no API route | Users cannot request a course |
| G8 | Assessment appeals have a table but no API route | Users cannot appeal |
| G9 | No scheduler for: expired skill attempts, departed-user archive, streak refresh, task-owner no-reply check | Must be run by hand or by an external scheduler |
| G10 | Parts of the web still read the demo store (for example shell current user, home redirect, trainee dashboard profile, session list) | Some screens can show demo values |
| G11 | Five XP rules are stored but not enforced | Settings have no effect |
| G12 | Final Assessment: rate limits are per server instance; two simultaneous assigns can create two open assessments (a database index is written but not merged); cancel deletes the record | Edge-case data issues |
| G13 | No retention, backup/recovery or load targets; load test was run only on a laptop with 4 users | Capacity unknown |
| G14 | No traceability from requirements to tests | Coverage of each requirement is unknown |

## 9. Risks

- AI output can be wrong; PM review is the control.
- Proctoring and AI-use signals can be bypassed or misread; they must not be the only basis for a decision.
- User work and answers are sent to an external AI provider (OpenRouter); consent and data rules need a decision.
- The repository is public; secrets must never be committed.

## 10. Open decisions

Hosting; Redis provider; file storage; email provider for production; ERP and Teams access; retention and recovery targets; owner and policy for the second assessment module (Final Assessment next to Skill Assessment); success measures.
