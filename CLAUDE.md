# PLANter

PLANter is a visual planning tool for code projects: a "game design document for websites and apps". A project is broken down into items (pages, components, functions, data, design, assets, security, testing, tech stack), which can be marked as part of the MVP, and that are connected with typed relationships ("belongs to", "triggers", "uses", "reads from", "protects", "tests"). The project can be viewed as a File view (items grouped by category) and as an interactive relationship map (React Flow). Both views are equally important. There is also a progress overview and, later, a todo list with sprints.

This is a thesis project (examensarbete) for a web developer education.

## How to work with me

- I am a student and I need to understand every line that goes into the project. Work in small steps, explain new concepts briefly (React Flow, Zod, Prisma, Row Level Security, middleware), and do not generate large amounts of code at once.
- If something in my plan is unclear, wrong or risky, say so before building it.
- Do not add features, libraries or tools that are not in this file or in the plan without asking first. This includes state management, UI and CSS.

## Tech stack

- Frontend: React + TypeScript (Vite), React Flow (`@xyflow/react`) for the relationship map
- Backend: Node.js + Express + TypeScript
- Validation: Zod (requests, item shapes, relationship rules)
- Database access: Prisma (schema, migrations, typed queries)
- Database and services: Supabase (PostgreSQL, Auth, Storage, Row Level Security)
- Tests: Vitest (frontend and backend), Supertest for API tests
- Hosting: Vercel (frontend), Heroku (backend). Backup: Render or Railway
- Design: Figma
- One GitHub repo with `frontend/` and `backend/`

## Architecture

```
React (Vercel) --login/register/logout--> Supabase Auth
React <--------session token (JWT)------- Supabase Auth
React --API requests + token--> Express (Heroku)
Express: verify token -> Zod validation -> ownership check -> logic -> Prisma
Prisma --> Supabase PostgreSQL (RLS, constraints)
```

Login, registration and logout are done in the frontend directly against Supabase Auth. Everything else goes through Express.

Guest mode: "Try without an account" (`GuestButton`) calls `signInAnonymously()`, which creates a real Supabase user without an email, only on click. The backend treats guests like any other user. The frontend checks `user.is_anonymous` to show `GuestBanner` and to warn before logout (a guest cannot log in again). `/save-account` adds an email with `updateUser`, and the link in that email opens `/reset-password`, where the password is chosen. The user id stays the same, so no data is moved.

A guest who already has an account uses `/connect-account` instead. `moveGuestToAccount` logs in with a separate in-memory client, calls `POST /api/projects/claim-guest` as the account with the guest's token in the body, and only then switches the browser's session, so a failure before the move never costs the guest their work. `services/guest.ts` verifies the guest token with Supabase and requires `is_anonymous`: never accept a guest id, and never move projects out of a normal account. Only `projects.user_id` changes, everything else follows the project.

### Rules that must not be broken

1. The frontend never reads or writes the database directly. Only Supabase Auth (and possibly Storage) is used from the frontend. All data goes through the Express API.
2. Every API route except a health check uses the `requireAuth` middleware. The user id comes from the verified token, never from the request body.
3. Prisma connects directly to Postgres and bypasses Row Level Security. Therefore every route that touches a project, item, relationship, task or sprint must check that the logged-in user owns it, using the shared helpers (`getOwnedProject`, `getOwnedItem`) or an owner filter in the query (`project: { userId }`). When a user does not own a resource, respond as if it does not exist (404).
4. All input is validated with Zod before it is used. Schemas live in `backend/src/schemas/`.
5. Row Level Security is enabled on every table in `public` (including Prisma's `_prisma_migrations`) with no policies (deny-all), as a safety net: the Supabase Data API can neither read nor write any table, only Express through Prisma can. Never disable it, and every migration that creates a table must also enable RLS on it. This differs on purpose from the original plan (ownership policies).
6. Secrets only in environment variables. The Supabase service role key and any AI API key exist only in the backend. Never put secrets in variables starting with `VITE_`.
7. Do not write own cryptography. Password handling stays in Supabase Auth.

### Templates and relationship rules

- Item types and relationship types come from a template. A template is defined in code in `backend/src/templates/` (for example `web.ts`): a list of item types, relationship types and which combinations are allowed. A project stores its template key (for example `"web"`).
- A template is plain data (strings, arrays, objects, no functions), so it can be sent as JSON. It contains:
  - item types: `key`, `label`, whether the type counts toward progress, `color` (`#RRGGBB`, the type's color in the whole UI), an optional `overviewCard` flag (at most one type: the project overview shows a card listing its items, none = no card), and help text for beginners: `description` (one plain sentence) and `example` (typical names, shown as the title placeholder)
  - relationship types: `key`, `label`, `inverseLabel` (for example "uses" / "used by"), `allowCycles`, optional `hasQuantity` (a connection of this type can have an amount), optional `requirement` (`outgoing`/`incoming`: shown in the item page's Requirements card from that side, presentation only), and `description` (help text)
  - the allowed combinations of source type, relationship type and target type
  - `groupColors`: the colors a group can have (`#RRGGBB`). Lighter than the item type colors and never the same, so a group never looks like an item type
  - `warningRules`: an item of `itemType` with no `relationship` in a `direction` (`incoming`/`outgoing`) gets a warning with `message` (for example a page with no component belonging to it)
  - `checklistItemTypes`: the categories people tend to forget (`itemType` + `label`, written as a todo like "Plan the tests"). The checklist has one check per entry, passed when the project has at least one item of that type
- Colors are presentation, like labels: they can be changed at any time without a migration. The database never stores a type color. A group stores its own hex, so changing `groupColors` does not change existing groups.
- Keys are permanent, labels are free. The database stores only keys (`items.type`, `relationships.type`, `projects.template`). The UI only shows labels, so a label can be changed at any time. A key is never renamed or removed in code alone: that needs a data migration (`UPDATE ... SET type = ...`) in a Prisma migration. If the frontend meets an unknown key, it shows it as "Unknown" instead of crashing.
- The frontend gets the template from `GET /api/templates/:key` (uses `requireAuth` like every other route). The template is never copied into the frontend.
- Never hard-code item types or relationship rules in route logic. Read them from the template.
- Relationships have one direction (for example "page uses component"). They are shown from both sides: the source item shows the `label` ("uses: Button") and the target item shows the `inverseLabel` ("used by: LoginPage").
- When a relationship type has `allowCycles: false`, creating A → B is rejected (400) if A can already be reached from B by following outgoing relationships of that type (a graph search in the relationship service).
- To create a relationship: look up the type of the source and target items in the database, then check with Zod and the template that the combination is allowed.
- Never take `projectId` from the request body for relationships. Load both items in one query filtered on the owner (`project: { userId }`). If not exactly two items are found, or their `projectId`s differ, respond 404. Use the items' `projectId` for the new row. The same applies to `itemId` and `sprintId` on tasks: they must belong to the task's project. Composite foreign keys enforce this in the database for relationships and `tasks.item_id`, but not for `tasks.sprint_id`, so the service check is required.
- Users can name items freely, but the category (item type) is fixed by the template.
- A game template (Could) is added as another template definition, with no change to the rest of the code.

### Data model

- `projects`: id, user_id (plain UUID of the Supabase user, no Prisma relation to `auth.users`), name, description (optional), template, created_at
- `items`: id, project_id, type, title, description, conditions (optional, max 500: requirements that are not items, like "only in summer", shown in the Requirements card), status (`planned` | `in_progress` | `done`), is_mvp, position_x, position_y, image_path (optional), created_at. `image_path` is the main photo (for example a Figma screenshot), see the images rule below.
- `relationships`: id, project_id, source_item_id, target_item_id, type, quantity (optional, `CHECK > 0`). Unique on (source, target, type). An item cannot be connected to itself. `quantity` is an amount ("House 2 made from 20 Wood"), only allowed on relationship types with `hasQuantity` in the template (400 otherwise). `PATCH /api/relationships/:id` changes only the quantity (`null` removes it): the items and the type never change.
- `tasks`: id, project_id, item_id (optional), title, done, sprint_id (optional)
- `sprints`: id, project_id, name
- `item_details`: id, item_id, title, url (optional), text (optional), image_path (optional), created_at. Detail rows of an item: its moodboard. A row with an image is a visual reference (title is the caption), a row with a link and no image is a link row (text is the note). No `project_id`: ownership is checked through the item (`item: { project: { userId } }`). Shown in `created_at` order. API: `/api/items/:itemId/details` (list, create) and `/api/item-details/:id` (edit, delete, image).
- `project_colors`: id, project_id, hex (`#RRGGBB`, stored in upper case), name (optional), created_at. The project's color palette. Unique on (id, project_id) so `item_colors` can use a composite foreign key. API: `/api/projects/:projectId/colors` and `/api/colors/:id`.
- `item_colors`: item_id, color_id, project_id. Primary key (item_id, color_id). Which palette colors an item uses. Composite foreign keys `(item_id, project_id)` and `(color_id, project_id)` make sure the item and the color are in the same project. Items only link to palette colors, they never own one. API: `GET /api/projects/:projectId/item-colors`, `PUT` and `DELETE /api/items/:itemId/colors/:colorId`.
- `project_inspirations`: id, project_id, title, url (optional), text (optional), image_path (optional), created_at. Inspiration for the whole project. Not part of progress. `image_path` is the path of the image in the private Supabase Storage bucket `inspiration-images` (`<projectId>/<uuid>.<ext>`), never a URL. `text` doubles as the image description. The API returns `imageUrl` (a signed URL valid for one hour) instead of the path.
- `groups`: id, project_id, name, description (optional), color, created_at. A user-made group of items, for example "Navigation". Not an item type: an item keeps its type and can be in several groups (or none). `color` is one of the template's `groupColors`: Zod checks `#RRGGBB` and the groups service checks the template (400 otherwise). Created without a color, a group gets the next color no group in the project uses yet. Unique on (id, project_id) so `group_items` can use a composite foreign key. API: `/api/projects/:projectId/groups` (list, create), `/api/groups/:id` (edit, delete).
- `group_items`: group_id, item_id, project_id. Primary key (group_id, item_id). Which items are in a group. Composite foreign keys `(group_id, project_id)` and `(item_id, project_id)` make sure the group and the item are in the same project. Deleting a group or an item only deletes these rows. API: `PUT` and `DELETE /api/groups/:id/items/:itemId`.

Length limits are enforced by Zod only (not in the database): project description max 500, item description max 500, item conditions max 500, title max 100, url max 2000, text max 2000 (item details and inspiration), color name max 100, group name max 100, group description max 500, color hex exactly `#RRGGBB` for palette and group colors (so a color is safe in a `style` attribute). `url` must be a valid URL using `http://` or `https://` (blocks `javascript:` links). Every text field that is saved starts from `textSchema` (or `urlSchema`) in `schemas/text.ts`, which rejects the null character `\u0000`: Postgres cannot store it, so it would otherwise be a 500. Keys checked against the template (item type, relationship type) stay plain `z.string()`.

Use database constraints, foreign keys (with cascade delete) and enums in addition to Zod.

- The project description is a column on `projects`, not an item type. MVP is the `is_mvp` flag on items, not an item type.
- Tech stack and design are ordinary item types: they have a status, count toward progress, can have relationships and appear on the map. No separate tables per category (that would hard-code types outside the template).
- Images (project inspiration, the main photo of an item, and item details) are stored in Supabase Storage (private bucket `inspiration-images`) and uploaded through Express: `PUT /api/inspirations/:id/image`, `PUT /api/items/:id/image` and `PUT /api/item-details/:id/image`. The body is the raw file (JPEG/PNG/WebP, max 5 MB). `express.raw()` enforces type and size, and a Zod schema (`schemas/images.ts`) checks that the file's first bytes are really an image. Shared code: `services/images.ts` and `middleware/imageBody.ts`. File paths are made by the server (`<projectId>/<uuid>.<ext>`). The frontend never talks to Storage, and gets `imageUrl` (a signed URL valid for one hour) instead of the path. Deleting an entry, an item or a project also deletes its files.
- Composite foreign keys `(item_id, project_id)` make sure relationships and tasks point at items in the same project.
- Deleting an item also deletes its relationships and tasks (cascade). The delete confirmation must say so (for example "This also deletes 3 tasks and 5 connections").
- Timestamps are `timestamptz`. The API sends ISO strings, and the frontend shows them in the user's local time.
- Every foreign key column that is not the first column of another index has its own index.

### Progress

- Completion = `done / (planned + in_progress + done)`, per item type and in total. In-progress items count as not finished.
- Only item types that count toward progress in the template are included. Project inspiration and item details are not items and never count.
- A project or category with no items is 0%, never a division by zero.
- Shown on the Tasks & progress page (a ring for the total, a bar per category) and as a slim bar on each category heading in the item list. There is no separate Progress page (`/progress` redirects to `/tasks`).

### Warnings and checklist

The tool should help you remember what is usually forgotten, without clutter. Both are pure functions in `services/` (no database, unit tested) and read their rules from the template where possible.

- Item warnings (`GET /api/projects/:id/warnings`, `services/warnings.ts`): one warning per item and broken rule. The template's `warningRules`, plus "an MVP item that is not done and has no tasks" (in code, not tied to a type). Shown as a "!" badge on the item in the list and on the map, and as a list on Tasks & progress and on the checklist page.
- Project checklist (`GET /api/projects/:id/checklist`, `services/checklist.ts`): every check with `passed`, never only the failed ones. `kind: "category"` (one per `checklistItemTypes` entry) or `kind: "readiness"` (`has_mvp`, `mvp_has_tasks`, `has_sprint`, `connections`). The readiness checks reuse `findWarnings`, so the checklist and the badges always agree. Empty never counts as passed (no MVP, no items).
- Check keys are stable like other keys, labels can change. The frontend only uses keys for navigation (`features/checklist/checkLinks.ts`).
- UI: Tasks & progress is one page with two sections and a sticky toggle that jumps between them (no scroll snap): "Progress & warnings" (progress, "Yet to plan" = the failed category checks, item warnings max 5) on top, "Tasks & sprints" below (New task and Sprints behind buttons). The checklist page (`/projects/:id/checklist`, not in the nav) shows every check with ✓/✗ (not done first, its `description` in a small "i" bubble in the last column) and a link to where it is fixed, and all item warnings. Each check has a one-sentence `description` from the backend (categories reuse the item type's template `description`).
- Add only rules where a missing link is almost always a real mistake. A rule that is often wrong (for example "every page must be protected", when many pages are public) gets ignored and clutters the UI.

### Help and onboarding

The tool must be understandable for a beginner, without cluttering the UI.

- Help about item types and connections lives in the template (`description`, `example`), never in React.
- Help about pages lives in `features/help/pageHelp.ts` (one `title` + `intro` per page key). `pageKeyFromPath` picks the key from the URL.
- Tutorial (`features/tour/`, own code, no library): each project page has a short tour (`TOURS` in `tourSteps.ts`) that starts by itself the first time the page is opened. A step points at an element with a `data-tour="<name>"` attribute, or at a list of them that sit next to each other (one spotlight around all, `unionBox` in `placeCard.ts`) (spotlight + Figma-style card with ✕, "2 of 6", Skip tutorial, Back, Next/Done), or is a card in the middle (`target: null`). The first step of every tour is the page's `PAGE_HELP` text. A step whose element is not on the page is skipped. `placeCard.ts` (pure, tested) picks the side, `useTargetRect` finds and measures the element. While a tour is open, `#root` is `inert` and the card is in a portal. Esc closes, arrow keys step. An element with no size counts as missing. A step can show a small SVG animation (`demo: "connect"`, `ConnectDemo.tsx`, static under reduced motion). `tourTargets.test.ts` fails if a step's target has no matching `data-tour` in the code, so add the attribute (or `tourId` on `MoodboardCard`) together with the step.
- The first card of the overview tour is the welcome ("Welcome to PLANter!"): new users land on the overview after creating a project. There is no separate welcome screen: an Amazon-style screen with arrows was tried and removed (2026-11-12) because it showed the same four things as the overview tour right after it.
- ✕ / Done marks this page's tour as seen. "Skip tutorial" stops all tours from starting by themselves. The round ? button (bottom right of every project page) shows the page's tour again, restarts the whole tutorial, or opens `/help`.
- `/help` lists how PLANter works, every page, every category and every connection (from the template), and can restart the tutorial. Linked from the footer, project settings and the ? button.
- New project ("Already got a good idea?"): `POST /api/projects` takes optional `items` (`type` + `title`), `groups` (`name`) and `tasks` (`title`), max 50 each, reusing the item, group and task schemas. The service checks item types against the template, places items with `startPosition`, colors groups with `pickGroupColor`, and saves everything in one `prisma.$transaction` (all or nothing). No connections: those are made on the map.
- Seen/skipped state is a flag in `localStorage` (`lib/storage.ts`, keys `planter:tour:<page>` and `planter:tour:off`), per browser only. Never used for real data.

## Scope (MoSCoW)

**Must (the MVP)**: register, log in and log out (Supabase Auth); projects CRUD; data protected per user; generic data model with one web template (pages, components, functions, data, design, assets, security, testing, tech stack) and a project description; items CRUD with status; typed relationships with Zod rules; File view; relationship map in React Flow; progress overview (planned vs completed, per category and total); API validation and error handling; deployed version; README; secrets in environment variables.

**Should**: create items and connections from the map and save node positions; todo list; impact view; warnings for overlooked things; filter the map; search items; mark items as MVP (`is_mvp`); item details (links and text per item) and project-level inspiration (with images); link tasks to items; sprints; automated tests for core logic; responsive layout; loading and error states and delete confirmation.

**Could**: game template; AI analysis ("what might I have missed?") and AI-created sprint plan, called only from the backend; MoSCoW tag on items; drag-and-drop sprint board; task dependencies; sprint dates and timeline; vision, target users and user journeys sections; auto-layout and grouping on the map; filter in the File view; dark mode. Built in sprint 5 (the user's own addition): the item moodboard (links, images, colors, one card per item), a main photo per item, and the project color palette on the Inspiration page. Fonts were planned and not built. Also built in sprint 5: the game template (`templates/game.ts`, chosen on the new-project page via `GET /api/templates`), amounts on connections (`quantity`, `hasQuantity`), the Requirements card (`features/requirements/`) with item conditions, and the demo game project "Emerald Brew".

**Won't**: real-time collaboration, code generation from the plan, integrations (GitHub, Linear, Figma), mobile app, templates beyond web and game, editor for user-created templates and item types, teams, roles, permissions and payments, automatic generation of a whole plan from an idea.

## Sprints (5 weeks, one sprint per week)

1. Foundation and first deploy: repo, Supabase, Prisma schema and first migration, RLS, Supabase Auth in the frontend, Express skeleton (token middleware, Zod middleware, error handler), deploy both parts, Figma wireframes, React Flow prototype.
2. Projects, template and items: project CRUD, web template in code, item CRUD, File view, ownership tests (including a test with two users).
3. Relationships and the map: relationships with Zod rules, React Flow map, connections shown in the File view, tests for relationship rules.
4. Progress and finished MVP: progress overview, polish and deploy the MVP, tests for progress, then start Should (create from map, todo list, sprints).
5. Understanding the plan, quality and finishing: impact view, warnings, remaining Should items, error and loading states, security review, README, AI-use documentation.

Current sprint: **5** (update this line when the sprint changes).

Cut line if time runs short: Could first, then search, filter, MVP marking and responsive layout. Tests and the security check are never cut. Tests are written in the same sprint as the logic.

## Project structure

```
planter/
  CLAUDE.md
  README.md
  frontend/
    src/                tests live next to the code they test (api.test.ts next to api.ts)
      lib/              supabaseClient.ts, api.ts (fetch wrapper that adds the token), storage.ts (localStorage)
      config/           env.ts
      auth/             AuthProvider, Login, Register, ProtectedRoute
      pages/            top-level pages
      features/         one folder per feature (items holds the File view, map, relationships, tasks, sprints, progress, warnings, checklist, groups, colors, moodboard, tour, help, ...)
      components/       shared UI components
  backend/
    tests/
    prisma/             schema.prisma, migrations/
    src/
      app.ts            Express app (exported, used by Supertest)
      server.ts         starts the server
      config/           env.ts (validates environment variables with Zod)
      middleware/       requireAuth.ts, validate.ts, errorHandler.ts, imageBody.ts
      routes/           one file per resource (projects, items, relationships, tasks, sprints, groups, colors, ...)
      services/         business logic, one file per resource. Ownership helpers: getOwnedProject (projects.ts), getOwnedItem (items.ts)
      schemas/          Zod schemas, text.ts (textSchema, urlSchema)
      templates/        web.ts, game.ts, index.ts
      lib/              prisma.ts, supabase.ts, storage.ts
      seed/             demo projects (npm run seed:demo)
      generated/        Prisma client (generated, not committed)
```

## Conventions

- TypeScript strict mode. No `any` without a comment explaining why.
- Routes are thin: validate, check ownership, call a service, return the result. Logic lives in `services/`.
- API errors have one shape: `{ "error": { "message": string, "details"?: unknown } }`. Use 400 for validation errors, 401 when not logged in, 404 when the resource does not exist or is not owned by the user. 409 when an action needs confirmation, for example when deleting or updating an item affects its relationships.
- User text (project description, item titles, details, inspiration) is stored as the user typed it, and is made safe when it is shown: the frontend renders it only as text (React escapes it), never as HTML (no `dangerouslySetInnerHTML`), and never in `href`/`src` unless it passed the `http(s)` URL check.
- Colors in the UI: one visual channel per meaning, so a color always means the same thing.
  - Item type = hue, read from the template (`TypeBadge` pill, colored strip or dot, map node strip). Set with the CSS variable `--type-color` (`typeColorVar` / `typeColorStyle` in `features/items/typeColor.ts`), and CSS falls back to grey for an unknown type.
  - Status = shape, never color (`StatusIcon`: empty circle planned, half in progress, filled with a check done). On the map, planned nodes also have a dashed border.
  - Group = a dot or border in the group's color (`GroupChip`, `--group-color` via `groupColorVar`).
  - MVP = the only filled badge (amber). Errors and warnings = `--danger`. No item type or group color is used for these.
  - Color never stands alone: the type label, status text or group name is always shown next to it (or as `aria-label`/`title`).
  - New type or group colors need at least 4.5:1 contrast on white when used as text (type colors) and 3:1 when only used as dots and borders (group colors).
- React components in PascalCase files, other modules in camelCase. Named exports.
- Code, comments, commit messages and documentation in English.
- Small commits with clear messages (for example `feat: add item CRUD routes`). Commit often.
- UI language is English unless I say otherwise.

## Commands

- Frontend (`frontend/`): `npm run dev` (Vite, port 5173), `npm test`, `npm run build`
- Backend (`backend/`): `npm run dev` (port 3000), `npm test`, `npm run build`, `npm run typecheck` (src, tests and configs)
- Test database: a local PostgreSQL on port 5432 (Postgres.app on macOS) must be running, with a database `planter_test`. If the `postgres` user has a password (Windows, Linux), set `TEST_DATABASE_URL` in `backend/.env` (`tests/testDatabaseUrl.ts`). `npm run test:db:migrate` applies all migrations to it (run again after every new migration). Tests never use Supabase: `tests/setup.ts` stops them if `DATABASE_URL` is not localhost.
- Demo data (`backend/`): `npm run seed:demo -- <supabase-user-id> [web|game]` creates (or replaces) both demo projects for that user, "Awesome Demo Portfolio" (web) and "Emerald Brew" (game). `web` or `game` creates only that one
- Prisma (`backend/`): `npx prisma migrate dev`, `npx prisma generate`, `npx prisma studio`

## Environment variables

Never commit `.env` files. Keep `.env.example` files with the names below and no values.

- Frontend: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL`
- Backend: `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `FRONTEND_URL` (for CORS), `PORT`, later `AI_API_KEY`

## Definition of Done

- All Must items work, including both the File view and the map, which show the same data
- Frontend and backend are deployed and tested end to end from another device
- Automated tests pass for relationship rules, progress calculation and ownership (including a test with two users)
- Security check done: RLS is enabled on every table (no rows from `select tablename from pg_tables where schemaname = 'public' and not rowsecurity;`, and a Data API request with the anon key returns nothing), ownership is checked on every route, all input goes through Zod, no secrets in the repo
- README explains how to install, configure and run the project
- AI use is documented in the thesis
- Each feature validates its input, shows loading and error states, and has been reviewed