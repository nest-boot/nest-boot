# Project Manager

Use this guide for changes under `apps/project-manager/`. The [repository guide](../../AGENTS.md) covers shared Nest Boot conventions and skills. Run the commands below from this directory. For initial setup, follow [Run locally](README.md#run-locally) from the repository root.

## Find the relevant code

- **API** — Start in `src/app/<domain>/`. Follow the resolver through the service to the repository. See [Verification](README.md#verification) for domain imports, connection definitions and resolver ownership.
- **Web** — Routes live in `web/app/`. Use [nest-boot-frontend](../../.agents/skills/nest-boot-frontend/SKILL.md) for TanStack Router, Apollo, permissions and edits. Use [thread-ui](../../.agents/skills/thread-ui/SKILL.md) for component composition. Check [installed UI conventions](web/README.md#ui-components) before updating registry files.
- **Agent output** — Follow [nest-boot-mastra](../../.agents/skills/nest-boot-mastra/SKILL.md). Generated fields consumed by the application must use `structuredOutput` and `result.object`. See [issue suggestions](ISSUE-SUGGESTIONS.md#graphql-surface) for the boundary between schema validation and domain checks.
- **Persistence** — Review [migration ownership](README.md#migration-ownership) and `src/database/migrations/` when changing entities. Check database changes with `pnpm nb database migration check` against the configured development database.
- **Translations** — Update both `locales/en/` and `locales/zh/`. Messages are public and shared with the browser. Check [namespace ownership, loading and Chinese terminology](README.md#translations) and run `pnpm i18next:check`.

## Trace a change across the API and client

1. Identify the actor, workspace and [resource permissions](README.md#workspace-resource-permissions). Enforce CASL and PostgreSQL RLS on the server. Check read and write abilities separately in the UI.
2. For workspace-scoped browser operations, reuse `workspaceRequest(workspace.slug)` where available. Carry the same scope through counts, filter option lookups, mutations and retries. Test with another workspace.
3. Change the code-first GraphQL definition in `src/app/`. Start or reload Nest in development via `pnpm dev` to refresh `schema.gql`. Keep client operations resource-first, such as `ProjectUpdate`.
4. Run `pnpm codegen` after changing the schema or adding, editing or deleting client operations. Review the generated diff in `web/gql/`. TanStack generates `web/routeTree.gen.ts` during development or build. Edit the source definitions and routes directly.
5. Use `Page` with one `PageLayout` and one or more `PageLayoutSection` children for business content, including single-card lists and setup screens. Check shared screens and forms before adding a grid. Use one [Card per independent work area](web/README.md#card-boundaries) and stack sibling Cards in the section.
6. On list screens, keep search, filters and sorting together in `DataFilter`. Use `Page` actions for page commands. Preserve drafts during background reads and retry only the read after a successful mutation. See [browser regressions](web/test/e2e/workspace-interactions.spec.ts).

## Preserve local product decisions

Use Linear as a reference. The [intentional differences](README.md#todo) apply to the API, client and tests.

- `Workspace` also owns team-level settings and workflows.
- Issue and project priority `0` means urgent. `null` means unset.
- Issue and project comments have three levels. Deeper replies stay at level three.

For assignment, scheduling and rollover, read [cycle decisions](CYCLES.md) before changing the shared assignment logic or editor preview. Use the workspace calendar and verify the persisted issue. Check [estimates](README.md#issue-estimates) and [archive and trash](README.md#archive-and-trash) for their respective rules.

## Verify the affected behavior

Give each end-to-end scenario its own workspace and data. Keep dependent steps such as a failed refresh and its retry in one test. For API behavior changes, cover the GraphQL operation in `test/e2e/` and the affected user flow in `web/test/e2e/`.

| Change                      | Commands                                  |
| --------------------------- | ----------------------------------------- |
| Types and lint              | `pnpm typecheck`, `pnpm lint`             |
| Server and web logic        | `pnpm test:unit`, `pnpm test:integration` |
| GraphQL and persistence     | `pnpm test:server:e2e`                    |
| Server suites               | `pnpm test:server`                        |
| Web logic and components    | `pnpm test:web`                           |
| Full-stack Playwright flows | `pnpm test:e2e`                           |
| Full application            | `pnpm build`, `pnpm lint`, `pnpm test`    |

For a focused cycle change, run the relevant cases from [reporting and verification](CYCLES.md#reporting-and-verification).

```bash
pnpm test:server:e2e test/e2e/cycle-sequences.spec.ts
pnpm test:e2e web/test/e2e/cycles.spec.ts
```
