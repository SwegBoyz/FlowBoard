# FlowBoard

FlowBoard is a self-hostable Kanban application for teams that need to track work, hand it between collaborators, and understand what is due. A board keeps tasks, ownership, deadlines, and the history of changes together. Analytics and an optional AI assessment draw on those same records, so a team can review progress without maintaining a separate status report.

![FlowBoard Product Launch in the running application, with task cards arranged by stage](docs/images/product-launch.png)

_The Product Launch board uses the repository’s development seed. Dates are relative to the seed run._

## What you can do

- **Organize projects.** Create an empty board or start with a software development, productivity, marketing, academic, or sprint template. The dashboard groups owned, shared, recent, starred, and archived boards.
- **Manage work.** Create and reorder lists, move cards between them, and choose which lists count as in progress or complete. Cards support priorities, dates, assignees, labels, checklists, comments, and archiving. Drag with a pointer or touch handle, or use Space and the arrow keys.
- **Find a task.** Search accessible boards by title, description, label, or assignee. Combine board filters for priority, assignee, label, dates, overdue status, and completion. Use Cmd/Ctrl + K for search or N to create a card on an editable board.
- **Collaborate.** Invite members by link, manage roles, transfer ownership, and review a paginated activity timeline. The board checks for changes across sessions on focus, reconnect, and a 15-second polling interval.
- **Review progress.** Analytics covers task status, priority, list distribution, member workload, upcoming deadlines, and recorded completions. The standard project overview works with the database alone. An optional OpenAI integration adds an assessment grounded in the board’s evidence.

## Technology and architecture

| Layer        | Implementation                                                                 |
| ------------ | ------------------------------------------------------------------------------ |
| Application  | Next.js App Router, React, strict TypeScript                                   |
| Interface    | Tailwind CSS, shadcn-compatible UI primitives, Lucide icons, dnd-kit, Recharts |
| Server       | Next.js Server Actions and Route Handlers, Auth.js credentials, Zod validation |
| Persistence  | PostgreSQL, Prisma ORM with the PostgreSQL driver adapter                      |
| Optional AI  | Official OpenAI SDK, Responses API, structured outputs                         |
| Verification | Vitest, React Testing Library, Node.js test runner, Playwright, PGlite         |

```mermaid
flowchart LR
    Browser["Browser"] --> App["App Router pages and React UI"]
    App --> Actions["Server Actions"]
    Browser --> HTTP["Route Handlers"]
    Actions --> Auth["Session and board authorization"]
    HTTP --> Auth
    Auth --> Services["Board, task and reporting services"]
    Services --> DB[("PostgreSQL via Prisma")]
    Services --> Summary["Summary service"]
    Summary --> DB
    Summary -->|Optional assessment| OpenAI["OpenAI Responses API"]
```

The diagram follows a protected board request. Pages render the initial view on the server. Client components handle interactive work such as drag previews and filters. During a move, the client updates its local order immediately and sends one command when the user drops the item. The server locks the board, checks membership and the expected board version, then commits the move in a transaction. A conflict or failed save rolls back the optimistic change and requests the current order.

| Source                                        | Responsibility                                                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/app`                                     | Pages, layouts, loading states and HTTP route handlers                                               |
| `src/features`                                | Feature components, Server Action entry points, shared permission definitions and interaction models |
| `src/components`, `src/lib`                   | Shared UI, navigation, themes and utilities                                                          |
| `src/server/db`, `src/server/services`        | Prisma access, authorization, transactional writes, reporting and activity                           |
| `src/server/validation`, `src/server/summary` | Input schemas, evidence construction, hashing and AI provider integration                            |
| `prisma`, `tests`                             | Database schema, checked-in migrations, development seed and automated tests                         |

### Database relationships

```mermaid
erDiagram
    User ||--o{ BoardMember : joins
    Board ||--|{ BoardMember : has
    BoardMember ||--o| BoardPreference : personalizes
    Board ||--o{ List : contains
    List ||--o{ Card : contains
    User o|--o{ Card : creates
    BoardMember ||--o{ CardAssignment : receives
    Card ||--o{ CardAssignment : assigns
    Board ||--o{ Label : defines
    Label ||--o{ CardLabel : categorizes
    Card ||--o{ CardLabel : carries
    Card ||--o{ ChecklistItem : tracks
    Card ||--o{ Comment : collects
    User o|--o{ Comment : authors
    Board ||--o{ Invitation : issues
    Board ||--o{ ActivityLog : records
    Board ||--o{ AISummary : stores
```

The diagram shows the project domain. The schema also includes session, authentication and summary lease records. Membership is unique per user and board. Composite foreign keys keep assignments and labels within the card’s board. List and card positions use unique, spaced `BIGINT` ranks. Most drops assign one intermediate rank. When a gap runs out, the transaction rebalances sibling positions. See the [Prisma schema](prisma/schema.prisma) and [migration history](prisma/migrations).

## Installation and database setup

Use Node.js **24.22.3** (pinned in `.nvmrc`), pnpm **11.25.0**, and either Docker with Compose or a reachable PostgreSQL instance. Run these commands from the repository root.

```sh
nvm install
nvm use
npm install --global pnpm@11.25.0
cp .env.example .env
openssl rand -base64 32
```

Paste the generated value into `AUTH_SECRET` in `.env`. The example database URL matches the local Compose service.

| Variable         | Required | Purpose                                                                                                      |
| ---------------- | -------- | ------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`   | Yes      | PostgreSQL connection string for the app, Prisma migrations and seed                                         |
| `AUTH_SECRET`    | Yes      | Random session secret of at least 32 characters. Keep it stable across restarts and replicas                 |
| `AUTH_URL`       | Yes      | Canonical app origin, such as `http://localhost:3000` locally or the public HTTPS origin in production       |
| `OPENAI_API_KEY` | Optional | Server-side credential for generating AI assessments                                                         |
| `OPENAI_MODEL`   | Optional | Defaults to `gpt-5.4-mini`. An override must support the provider’s structured output and reasoning settings |

```sh
docker compose up -d --wait db
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm dev
```

Compose runs PostgreSQL 17 on loopback port 5432 and stores its data in a named volume. If you supply your own development database, set its URL and skip the Compose command. Installation generates the Prisma client. Open the registration page, sign in, then choose **Create board**. [Local registration](http://localhost:3000/register)

### Optional development seed

```sh
pnpm db:seed
```

The seed creates **FlowBoard Product Launch** with 18 cards across Backlog, To Do, In Progress, In Review, and Done. It creates the fixture in a transaction and skips an existing sample board on reruns. Its owner is a separate fixture identity without a seeded password. Newly registered accounts see their own dashboard and can create a board immediately. To inspect the seed records locally, run `pnpm exec prisma studio` against the development database.

### Development commands

| Command                                      | Purpose                                                                                  |
| -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm dev`                                   | Start the development server                                                             |
| `pnpm db:generate`                           | Regenerate the client after a schema change                                              |
| `pnpm db:migrate:dev --name describe_change` | Create and apply a migration on a development database. Commit it with the schema change |
| `pnpm db:migrate`                            | Apply pending checked-in migrations                                                      |
| `pnpm db:validate` / `pnpm db:check`         | Validate the Prisma schema / check connectivity with a SQL query                         |
| `pnpm format:check` / `pnpm format`          | Check formatting / apply Prettier                                                        |
| `pnpm lint` / `pnpm typecheck`               | Check ESLint rules / generate types and check TypeScript                                 |
| `pnpm build` / `pnpm start`                  | Build and serve a standard Next.js production build                                      |

## Testing

```sh
pnpm exec playwright install chromium
pnpm test
```

The full runner provisions a fresh in-memory PostgreSQL instance with PGlite, applies migrations, runs unit and security tests, builds the app, and runs database, HTTP and browser tests. It overrides database and authentication settings for child processes and exercises the OpenAI SDK through a local simulated provider. The test database is discarded at exit.

| Command                                    | Scope                                                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:unit`                           | Permission rules, validation, ordering, calculations, AI contracts and component behavior                                       |
| `pnpm test:security`                       | Focused security regressions using the Node.js test runner                                                                      |
| `pnpm test:integration`                    | Persistence, rollback, concurrent moves, reporting, invitations and access control                                              |
| `pnpm test:e2e`                            | Browser workflows including registration, board editing, persisted drops, role restrictions, mobile use and AI failure handling |
| `pnpm test:movement` / `pnpm test:summary` | Isolated suites for ordering or summary generation                                                                              |

If Chrome is already installed, `FLOWBOARD_BROWSER_CHANNEL=chrome pnpm test` selects it. The CI workflow also defines a container smoke test against PostgreSQL. [CI workflow](.github/workflows/ci.yml)

## API overview

FlowBoard primarily uses session-authenticated pages and Server Actions. Board, list and card edits, movement, and summary generation use Server Actions. The following HTTP endpoints serve the browser and operational probes.

| Method and path                      | Purpose and access                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/health`                    | Public readiness probe. Returns 200 when the migrated Board table can be queried through Prisma and 503 when unavailable |
| `GET/POST /api/auth/[...nextauth]`   | Auth.js session and authentication handlers                                                                              |
| `GET /api/search?q=term`             | Signed-in card search across accessible boards. Accepts 1–120 trimmed characters and returns up to 25 results            |
| `GET /api/boards/{boardId}/revision` | Board members read the current version for change detection                                                              |
| `GET /api/boards/{boardId}/members`  | Board members read the roster. Owners can also see pending invitations                                                   |
| `POST /api/boards/{boardId}/members` | Role-checked JSON commands with an `op` of `invite`, `revoke`, `role`, `remove`, `leave`, or `transfer`                  |
| `POST /api/invitations/accept`       | Signed-in recipient submits the invitation token and joins the board if the email and token checks pass                  |

Protected JSON routes require the session cookie. Membership POSTs require JSON and a matching `Origin`. Their responses distinguish missing authentication (401), denied access (403), invalid input (400), and membership conflicts (409). [Route handlers](src/app/api)

## Board permissions

| Operation                                                             |     Owner      | Member | Viewer |
| --------------------------------------------------------------------- | :------------: | :----: | :----: |
| View cards, comments, activity, roster, analytics and saved summaries |      Yes       |  Yes   |  Yes   |
| Star or unstar a board for yourself                                   |      Yes       |  Yes   |  Yes   |
| Manage lists, cards, assignments, labels, checklists and comments     |      Yes       |  Yes   |   —    |
| Move cards and reorder lists                                          |      Yes       |  Yes   |   —    |
| Generate an AI summary when configured                                |      Yes       |  Yes   |   —    |
| Edit settings, duplicate, archive or restore the board                |      Yes       |   —    |   —    |
| Permanently delete an archived board                                  |      Yes       |   —    |   —    |
| Invite, revoke invitations, remove members and change roles           |      Yes       |   —    |   —    |
| Transfer ownership                                                    |      Yes       |   —    |   —    |
| Leave the board                                                       | After transfer |  Yes   |  Yes   |

Each board has one owner. An ownership transfer updates both memberships atomically and revokes outstanding invitations. Personal stars affect only the requesting user. Archived boards restrict content edits. [Permission definitions](src/features/membership/permissions.ts)

## AI summary workflow

```mermaid
flowchart TD
    Read["Authorized board read"] --> Facts["Calculate task, deadline, checklist and workload facts"]
    Facts --> Standard["Display standard project overview"]
    Facts --> Request{"Owner or member requests generation with a configured key?"}
    Request -->|No| View["View overview and any saved assessment"]
    Request -->|Yes| Cache{"Matching context hash and UTC date?"}
    Cache -->|Yes| Saved["Return cached assessment"]
    Cache -->|No| Guard["Check rate limits and acquire board lease"]
    Guard --> Model["Send bounded metrics and anonymous evidence IDs to OpenAI"]
    Model --> Validate{"Valid structure and permitted evidence?"}
    Validate -->|Yes| Persist["Resolve evidence locally and save assessment"]
    Validate -->|No or provider failure| Error["Show generation error and retain standard overview"]
```

PostgreSQL supplies the counts. The model selects a health category and ranks supplied evidence for sections such as risks, blockers and weekly priorities. Zod checks the response shape, and the server checks the selected evidence against the section’s allowed IDs. Names, dates and factual statements in the displayed assessment come from local records. Raw card descriptions, comments, account details and credentials stay outside the prompt.

Uncached generation has a 16,000-byte input limit and a 20-second provider timeout. A board lease prevents overlapping generation, with limits of four attempts per user and eight per board per 15 minutes. The UI shows when a saved assessment may be outdated. Viewers can read saved assessments. [Summary implementation](src/server/summary)

## Security design

- **Credentials and sessions.** The credentials flow hashes a SHA-256 digest of the password with bcrypt, so long UTF-8 passwords are covered in full. Auth.js uses a seven-day session lifetime plus server-side revocation records. Sign-out revokes the current session. Changing the password invalidates existing sessions across devices. Credential attempts are rate-limited.
- **Authorization and isolation.** Server mutations derive the actor from the session, validate input and scope resource IDs to the board. Sensitive writes lock the board before checking membership. Database constraints enforce membership uniqueness and prevent cross-board list placement, assignments and labels.
- **Browser input.** POST requests require an origin matching the configured application origin. Auth.js applies its own CSRF checks to authentication requests. Membership commands use strict Zod schemas and bounded JSON bodies. User-authored card text and comments are rendered as text.
- **Invitations.** The application issues cryptographically random, email-bound links, stores token digests, and checks expiry, revocation and prior use on acceptance. Links expire after seven days. The owner shares the link directly.

## Deployment

Build the migration and runtime images from the same revision. Supply a migrated PostgreSQL database reachable from the containers and a reverse proxy that serves the canonical HTTPS origin. The production build can run without database or AI credentials.

```sh
docker build --target db-tools -t flowboard-db .
docker build -t flowboard-web .
docker run --rm --env-file /path/to/runtime.env flowboard-db
docker run -d --name flowboard-web --env-file /path/to/runtime.env \
  -p 127.0.0.1:3000:3000 flowboard-web
curl --fail http://127.0.0.1:3000/api/health
```

Replace the env-file path with your private runtime configuration. Run the migration job once per release before starting the application replicas. The runtime image serves Next.js standalone output as a non-root user. To exercise these images against the local Compose database, add `--network flowboard_default` to both runs and use `db` as the database hostname inside the containers.

For a Node.js deployment, run `pnpm build:production`, apply `pnpm db:migrate`, then run `pnpm start:production` with the required variables exported. To load a runtime file explicitly, use `node --env-file=.env scripts/start-production.mjs`. [Dockerfile](Dockerfile) · [Compose configuration](compose.yaml) · [Environment example](.env.example)

## Known limitations

- Cross-session updates use revision polling. Another collaborator’s changes can take a polling interval to appear.
- Large lanes initially render 30 cards at a time. Board-local search still receives descriptions for the whole board, so the initial payload grows with board size.
- Completion history begins with recorded events. Reopening and completing a card again creates another event. Workload counts open assignments, so a shared task can appear under multiple people.
- Authentication uses email and password. Invitations require manual link sharing. AI generation requires a compatible model and a working provider connection.

## Future improvements

Potential next steps include server-paginated board search and card loading for larger projects, push-based revision notifications for active collaborators, and email delivery for invitation links. Production concurrency and browser rendering measurements would help prioritize these changes.
