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

## Project Manager

For a full-stack reference, see [Project Manager](../apps/project-manager/README.md#run-locally) and its [web client](../apps/project-manager/web/README.md). The application includes workspaces, issue and project workflows, GraphQL, file storage and background workers.
