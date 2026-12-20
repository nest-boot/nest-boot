# Examples

## Standalone Nest API

We recommend the [Vite example](vite/) as a starting point for a new Nest Express API. It runs without a web entry. From the workspace root, start the API and open the URL printed by Vite. Edit the greeting controller and request `/` again to see the change.

```bash
pnpm install --frozen-lockfile
pnpm turbo run build --filter=@nest-boot/example-vite^...
pnpm --filter @nest-boot/example-vite dev
```

For production, run `pnpm turbo run build --filter=@nest-boot/example-vite` and `pnpm --filter @nest-boot/example-vite start`.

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

With `nestBoot()` and `tanstackStart()`, one `vite build` produces browser assets in `dist/client` and the Node server in `dist/server`. Keep the entire `dist` directory alongside `package.json` and the production dependencies, including `@nest-boot/tanstack-start`. Run `node dist/server/server.js` to serve both the API and the web app.

The image sets `HOST=0.0.0.0` and `PORT=3101`. Outside Docker the example defaults to `127.0.0.1:3101`.

## Project manager

The [project manager](project-manager/) runs Nest Boot and TanStack Start in one process. Nest serves GraphQL, authentication, files and the [web UI](project-manager/web/) on the same port.

Run these commands from the repository root.

```bash
pnpm install --frozen-lockfile
docker compose up -d postgresql mailpit valkey rustfs-init
cp examples/project-manager/.env.example examples/project-manager/.env
pnpm turbo run build --filter=@nest-boot/example-project-manager^...
pnpm --filter @nest-boot/example-project-manager nb database migration up
pnpm --filter @nest-boot/example-project-manager dev
```

Open `http://localhost:3000`. Read account verification emails in Mailpit at `http://localhost:38025`.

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
Run `pnpm --filter @nest-boot/example-project-manager nb queue start --queue file --queue schedule`
in a separate terminal to process file imports and purge expired records.

Workspace pages use the Auth workspace slug in the URL and send it in the
`x-workspace` request header. The API also accepts a workspace ID in that
header. Auth resolves either value to the workspace ID used for membership and
row-level policies.
