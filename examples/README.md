# Examples

The workspace project management example has two applications:

- `client`: TanStack Start, Apollo Client, Better Auth, and shadcn UI.
- `server`: NestJS, GraphQL, Better Auth, MikroORM, and PostgreSQL.

From the repository root:

```bash
pnpm install --frozen-lockfile
docker compose up -d postgresql mailpit valkey rustfs-init
cp examples/server/.env.example examples/server/.env
pnpm exec turbo run build --filter=@nest-boot/example-server
pnpm --filter @nest-boot/example-server command database migration up
```

Start the server in one terminal.

```bash
pnpm --filter @nest-boot/example-server dev
```

Start the client in another terminal.

```bash
pnpm --filter @nest-boot/example-client dev
```

Open `http://localhost:3000`. Requests under `/api` are proxied to the server
at `http://localhost:4000`. The local Mailpit inbox is at
`http://localhost:38025` for account verification emails.

To manage issues, create a workspace and open **Issues** in its
sidebar. Auth generates the workspace slug, which owners can edit in **Settings**.
Create issues directly in the workspace. Numbers start at `#1` and increase
within the workspace. Each new workspace has Backlog, Todo, In progress, Done,
and Canceled statuses. Open **Issue statuses** to customize them. The issue
editor reads them from `Workspace.issueStatuses`.

Open **Projects** to create a project. Choose a project in the issue editor to
associate the issue with it. The project page lists its issues.

The **Issues** page has Active, Archived, and Trash views. Open **Recently
deleted projects** from the **Projects** page. Deleted records can be restored
for 30 days. Archived issues can be restored at any time.
Run `pnpm --filter @nest-boot/example-server command queue start --queue file --queue schedule`
in a separate terminal to process file imports and purge expired records.

Workspace pages use the Auth workspace slug in the URL and send it in the
`x-workspace` request header. The API also accepts a workspace ID in that
header. Auth resolves either value to the workspace ID used for membership and
row-level policies.
