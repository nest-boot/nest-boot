---
name: nest-boot-testing
description: Plan, write, reorganize, or debug Nest Boot v8 application and package tests with Vitest, @nestjs/testing, and fast-check. Use whenever adding or updating unit, PGlite integration, or real-service E2E suites (including tests for newly scaffolded or refactored modules), reproducing regressions, testing module wiring and cross-application isolation, or running property and mutation tests. Pair with nest-boot-module-design for directory/build scaffolding and nest-boot-graphql for GraphQL schema design.
---

# Nest Boot testing

## Plan around observable behavior

State the invariant, the smallest counterexample and the visible result or side effect. Keep one authoritative test per behavior. Add a consumer case only for a distinct integration risk. See [GraphQL contracts](references/graphql-contracts.md) for package ownership and lifecycle cases.

Use the [bug fix workflow](../nest-boot-bugfix/SKILL.md) to verify the failure before changing the implementation. For test reorganizations, compare assertions and results under the same service configuration.

Split long suites by observable behavior. Only test cases with `.spec`, `.spec-d`, `.test` or `.test-d` immediately before the extension get 1,000 code lines. Keep fixtures, helpers and startup scripts within 500 even under `test/` or `web/test/e2e/`. Extract reusable setup by responsibility and keep assertions in the suite.

## Choose a test boundary

- Use co-located compile-time `*.spec-d.ts` tests for public signature acceptance and rejection. Run package `typecheck`.
- Use co-located Vitest unit `src/**/*.spec.ts` tests for pure transformations, rules, calculations and isolated collaborators without real I/O. Use `it.each` for named scenarios with the same assertion.
- Exercise module wiring, GraphQL schema generation and in-memory PGlite (`driver: PgliteDriver, dbName: "memory://"`) persistence in process under `test/integration/*.spec.ts`. Use `test/e2e/*.spec.ts` when the claim depends on HTTP/SSE transport, CLI process startup or external PostgreSQL, Redis or S3 services. Verify the intended cases actually ran.

### Project Manager

From `apps/project-manager`, choose the runner by the behavior under test.

- `pnpm test:server` runs `server-unit`, `server-integration` and `server-e2e`. For one API flow, run `pnpm test:server:e2e test/e2e/cycle-sequences.spec.ts`.
- `pnpm test:web` runs `web-unit` beside web code and local lint rules, plus `web-integration` in `web/test/integration/` for components mounted in Chromium.
- `pnpm test:e2e` runs Playwright against the running application. Use `web/test/e2e/**/*.spec.ts` for these flows, e.g. `pnpm test:e2e web/test/e2e/cycles.spec.ts`.
- `pnpm test:unit` and `pnpm test:integration` each run one layer across both Vitest configurations. For a single side use `pnpm test:server:unit`, `pnpm test:web:unit`, `pnpm test:server:integration` or `pnpm test:web:integration`.

## Use @nestjs/testing for container behavior

Create multi-provider, persistence and GraphQL suites in `test/integration` and `test/e2e` with `Test.createTestingModule` instead of manually `new`-ing `@Injectable()` services, repositories, resolvers or `Object.create(*.prototype)` stubs—manual graphs bypass `*Module.forRoot`, `@Repository` entity discovery, `DiscoveryService` scanning and SDL checks. Override unrelated external boundaries before `compile()`, keeping the providers, guards and registration under test real.

For a PGlite integration test that only checks submission, override unrelated `QueueManager` and `ScheduleRegistry` providers before compilation. Keep the real job provider and stub `add` or `addBulk` with `vi.spyOn` and a typed mock result. A spy alone calls the real method. For in-process tests of actual registration and execution, use [Queue’s memory transport](../nest-boot-queue/references/install.md) and start the relevant workers. Inspect schedule IDs with `job.queue.getJobSchedulerIds()`.

When testing under a forked RLS `EntityManager` (`em.fork({ session })`), call `RequestContext.set(EntityManager, scopedEm)` inside the `RequestContext.run(..., { type: "test", moduleRef })` callback (after the `"database"` context middleware runs) so injected services and contextual repositories use the scoped session.

Await `moduleRef.init()` for lifecycle hooks or create a Nest app and await `app.init()` for transport tests. Close the owner in awaited `try ... finally` or `afterEach` / `afterAll` teardown, including on initialization failure. Restore clocks, mocks and service state.

For isolation, start two containers with conflicting settings in the same process. Check both positive and negative membership in each after the second startup. Reverse the order if registration order matters. For cancellation, coordinate on an event or deferred promise and verify resource release as well as the response.

## Use fast-check for families of inputs

Use an independent oracle such as a simple balance model or the equivalent query with repeated selections merged. With fast-check v5, await `fc.assert(fc.property(arbitrary, async (input) => { ... }))`. Generate valid inputs directly, bound their size and reset state per case. Use unique keys for real services.

- **Time transitions** — When simulating elapsed time in a database, advance scheduled dates, recorded instants and relevant history together. Assert an expected boundary before testing a retry or time zone change. Two equal readings can both be wrong.
- **Races** — Control promise completion with `fc.scheduler()`. Preserve failing schedules with `fc.schedulerFor(...)`. Synchronize real sockets and timers explicitly.
- **Sequences** — Use a bounded array for unconditional inputs. For operations with preconditions, use `fc.commands()` and `fc.asyncModelRun()` to check state and effects after each step.
- **Trees** — Bound fan-out and depth with `fc.letrec()` and `fc.oneof({ maxDepth }, ...)`, placing a terminal branch first.

Record the counterexample, seed and path. Replay with `{ seed, path }` on the same version. Keep the reduced example, remove replay options and rerun with fresh generation.

## Mutation testing

Use mutation tests for meaningful algorithm and state decisions. Start with a passing focused suite and verify it exercises the changed code.

- For a manual check, alter one decision in a disposable copy. For example, change `nextAvailable < 0` to `nextAvailable <= 0`. A client with four points should be able to spend exactly four after a rejected debit of five. Restore the change and rerun the clean suite.
- Run the owning package’s script, e.g. `pnpm --filter @nest-boot/graphql-rate-limit test:mutation`. Participating packages re-export `stryker.config.mjs` from the root. The shared Stryker configuration targets Vitest unit tests and excludes specs from mutation. Local results are incremental. Use `--force` after dependency or configuration changes. Inspect `reports/mutation/mutation.html` in the package.
- For hooks only reached through integration or E2E, [target the relevant files](references/graphql-contracts.md) with both `--mutate` and `--testFiles`. Keep shared defaults focused on units.
- A relevant assertion failure demonstrates detection. Investigate survivors for observable differences and missing execution. Strengthen the smallest distinguishing example. Skip equivalent changes. Treat timeouts, build errors and unrelated failures as inconclusive. Report unverified cases.

## Verify from the repository root

Rebuild changed workspace exports. Substitute the owning package and test path.

```bash
pnpm turbo run build --filter=@nest-boot/graphql-rate-limit...
pnpm --filter @nest-boot/graphql-rate-limit exec vitest run test/integration/operation-cost.spec.ts
pnpm --filter @nest-boot/graphql-rate-limit typecheck
pnpm --filter @nest-boot/graphql-rate-limit test:cov
```
