---
name: nest-boot-testing
description: Plan, write, reorganize, or debug Nest Boot v8 package tests with Vitest, @nestjs/testing, and fast-check. Use for regression reproduction, test placement, module wiring, cross-application isolation, property testing, mutation testing, real-service E2E, and flaky lifecycle tests. Use nest-boot-module-design for scaffolding a package and nest-boot-graphql for designing GraphQL operations.
---

# Nest Boot testing

## Plan around observable behavior

State the invariant, the smallest counterexample and the visible result or side effect. Keep one authoritative test per behavior. Add a consumer case only for a distinct integration risk. See [GraphQL contracts](references/graphql-contracts.md) for package ownership and lifecycle cases.

Use the [bug fix workflow](../nest-boot-bugfix/SKILL.md) to verify the failure before changing the implementation. For test reorganizations, compare assertions and results under the same service configuration.

## Choose a test boundary

- Use compile-time tests for public signature acceptance and rejection. Run package `typecheck`.
- Use Vitest unit tests for transformations, rules and calculations. Use `it.each` for named scenarios with the same assertion.
- Exercise module wiring in process. Use E2E when the claim depends on transport, process startup or a backend. Verify the intended cases actually ran.

## Use @nestjs/testing for container behavior

Create a graph with `Test.createTestingModule`. Override unrelated dependencies before `compile()`. Keep the providers, guards and registration under test real.

Await `moduleRef.init()` for lifecycle hooks or create a Nest app and await `app.init()` for transport tests. Close the owner in awaited teardown, including on initialization failure. Restore clocks, mocks and service state.

For isolation, start two containers with conflicting settings in the same process. Check both positive and negative membership in each after the second startup. Reverse the order if registration order matters. For cancellation, coordinate on an event or deferred promise and verify resource release as well as the response.

## Use fast-check for families of inputs

Use an independent oracle such as a simple balance model or the equivalent query with repeated selections merged. With fast-check v5, await `fc.assert(fc.property(arbitrary, async (input) => { ... }))`. Generate valid inputs directly, bound their size and reset state per case. Use unique keys for real services.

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
pnpm --filter @nest-boot/graphql-rate-limit exec vitest run test/integration/operation-complexity.spec.ts
pnpm --filter @nest-boot/graphql-rate-limit typecheck
pnpm --filter @nest-boot/graphql-rate-limit test:cov
```
