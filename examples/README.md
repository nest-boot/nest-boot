# Examples

## Nest Boot and TanStack Start in one process

The [TanStack Start example](tanstack-start/) runs Nest Express and React on one port. It needs no database or external services.
From the workspace root, install dependencies and start the example with Vite.

```bash
pnpm install --frozen-lockfile
pnpm turbo run build --filter=@nest-boot/example-tanstack-start^...
pnpm --filter @nest-boot/example-tanstack-start dev
```

Open `http://127.0.0.1:3101` and select **Send request**. The initial render, the server function and the **Open Nest API** link all call the same service. Each request has its own ID.

Stop the development server before building. To exercise both development and production in Chromium, run the following commands.

```bash
pnpm turbo run build --filter=@nest-boot/example-tanstack-start
pnpm --filter @nest-boot/example-tanstack-start exec playwright install --only-shell chromium
pnpm --filter @nest-boot/example-tanstack-start test:e2e
pnpm --filter @nest-boot/example-tanstack-start start
```

### Production image

Build from the repository root so Docker can include the local Nest Boot packages.

```bash
docker build -f examples/tanstack-start/Dockerfile -t nest-boot-tanstack-start .
docker run --rm -p 127.0.0.1:3101:3101 nest-boot-tanstack-start
```

The build runs Nest first because it clears `dist`, then Vite writes browser assets to `dist/web/client` and the SSR handler to `dist/web/server`. Keep the entire `dist` directory alongside `package.json` and the production dependencies. Run `node dist/main.js` from the directory containing `package.json` to serve both the API and the web app.

The image sets `HOST=0.0.0.0` and `PORT=3101`. Outside Docker the example defaults to `127.0.0.1:3101`.

## Project manager

The [Vite client](project-manager/client/) and [Nest server](project-manager/server/) run as separate processes. The client renders pages in the browser.

Run the following commands from the repository root.

```bash
pnpm install --frozen-lockfile
docker compose up -d postgresql mailpit valkey rustfs-init
cp examples/project-manager/server/.env.example examples/project-manager/server/.env
pnpm turbo run build --filter=@nest-boot/example-server --filter=@nest-boot/example-client^...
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

Open `http://localhost:3000`. Vite proxies backend requests, including `/graphql`, `/api/auth` and `/mcp`, to `http://127.0.0.1:4000`. The local Mailpit inbox is at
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
