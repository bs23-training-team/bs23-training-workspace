# API module: `dashboard`

**Owner:** E01 · **Requirements:** SRS UI-01, UI-03 · PRD US03

PM dashboard (All Users, Skill reports, Course requests, Leave requests work cards + Needs your attention) and the personal trainee dashboard.

## Routes

| Route | Role | What it answers |
|---|---|---|
| `GET /dashboard/pm` | PM | Figures over the users the signed-in PM manages |
| `GET /dashboard/me` | USER | The caller's own courses, assessments and this month's attendance |

Both routes only read. Course progress comes from `LearningService`; day statuses come from the attendance
module's `computeDayStatuses` (imported directly, because `AttendanceModule` exports no service, so
that days are never counted a second way). Other modules' tables are read, never written
(docs/architecture.md §3.3 rule 5).

## Sector snapshots

`SectorSnapshotService` writes `SectorSnapshot`, the data of the sector growth chart: for each workspace and
sector, the average percentage of each active user's newest submitted evaluation. It runs when the API starts
and every 6 hours (not when `NODE_ENV=test`) and updates the current month only, so a past month keeps its last
value. A user without a score is left out; position `OTHER` has no snapshot sector. Growth is measured from the
first month stored. The chart is about the whole workspace, so its user counts include every PM's active users,
unlike the other figures of the PM dashboard.

## Files

```
dashboard/
├── dashboard.module.ts           # imports IdentityModule (guards) and LearningModule (course progress)
├── dashboard.controller.ts       # the two routes
├── dashboard.actor.ts            # the caller, read from req.user
├── dashboard.service.ts          # the figures of both dashboards (reads only)
├── dashboard.attendance.ts       # day statuses of several users in one batch
├── dashboard.rules.ts            # pure rules: sectors, attendance tally, sector averages and growth
├── dashboard.snapshot.ts         # writes this month's sector snapshots
├── dashboard.snapshot.spec.ts    # tests (Vitest)
├── dashboard.controller.spec.ts  # tests (Vitest)
└── dashboard.service.spec.ts     # tests (Vitest)
```

The shared response types are in `packages/contracts/src/dashboard/`.

## Rules

- Business rules live here, not in `apps/web` (SRS: NestJS owns authority).
- Check role, workspace and record access on every route.
- Talk to another module only through its exported service or an outbox event, never by writing
  to its tables.
- Imports between our own files end in `.js` (ESM): `import { DashboardService } from './dashboard.service.js';`
- Database models for this module: your section in `apps/api/prisma/schema/` (see its README).
