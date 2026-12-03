# API module: `directory`

**Owner:** E02 · **Requirements:** SRS DIR-01–05 · PRD US04–US06

Users, teams, memberships, the user profile, RND feedback versions, the Archive, the header search, the own profile and the kudos
peer list. Shared types: `packages/contracts/src/directory/`.

## Routes

Every route needs a signed-in account (`JwtAuthGuard`) and a role (`RolesGuard`). Identity comes only from `req.user`
(`{ sub, sid, workspaceId, role }`), never from the query or the body. A PM reads every user of the workspace; only the PM who
manages a user (`User.pmId`) changes it. Another PM gets `403` with the body code `FORBIDDEN_SCOPE`.

| Route | Role | What it does |
|---|---|---|
| `GET /directory/users` | PM | All Users: active users, filters `q` (name or User ID), `position`, `resource`, `skill`, paging. `managedByYou` per row |
| `GET /directory/users/:userId` | PM | Profile and feedback history. Every PM reads the same history; only the managing PM writes feedback |
| `PUT /directory/users/:userId` | PM (own users) | Edit user. A new departure date after today brings an archived user back to All Users |
| `POST /directory/users/:userId/feedback` | PM (own users) | Saves RND feedback as a new version (old versions are never changed) |
| `GET /directory/archive` | PM | Archived users (`archivedAt` set). `managedByYou` per row |
| `GET /directory/export/users` | PM | Rows for "Export all user info" (the web builds the XLSX) |
| `GET /directory/search?q=` | PM | Header search: name or User ID (never email), active and archived, a few results |
| `GET /directory/skills` | PM | Skill names for the "All skills" filter (reads E03's `Skill` table) |
| `GET /directory/teams` | PM | Every active team of the workspace. `managedByYou` per team |
| `POST /directory/teams` | PM | Creates a team. The caller becomes its PM |
| `PATCH /directory/teams/:id` | PM (own team) | Renames a team |
| `DELETE /directory/teams/:id` | PM (own team) | Deletes a team |
| `GET /directory/me` | USER | Own profile |
| `PUT /directory/me` | USER | Changes only the own `name` and `bio` |
| `GET /directory/peers?cursor=&limit=` | USER | Kudos picker: active users of the same workspace with the same `resource` as the caller, without the caller. Only `userId` and `name` |

## Rules

- Business rules live here, not in `apps/web` (SRS: NestJS owns authority).
- Check role, workspace and record access on every route.
- The search text (`q`, header search) finds by name or User ID only, never by email (PRD FR-DIR-02). `%` and `_` are ordinary
  characters in it, not SQL wildcards (real-database test `apps/api/test/directory-search-wildcards.e2e-spec.ts`).
- Moving a user to the Archive is not done here: the departure-date job of E01 (`identity/lifecycle.ts` and its CLI) sets
  `archivedAt`. This module lists the archived users and clears `archivedAt` when a PM gives a new departure date after today.
- Talk to another module only through its exported service or an outbox event, never by writing to its tables.
- Imports between our own files end in `.js` (ESM): `import { DirectoryService } from './directory.service.js';`
- Database models for this module: your section in `apps/api/prisma/schema/` (see its README).
