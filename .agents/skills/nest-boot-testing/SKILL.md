---
name: nest-boot-testing
description: Plan, write, reorganize, or debug Nest Boot v8 package tests with Vitest, @nestjs/testing, and fast-check. Use for regression reproduction, test placement, module wiring, cross-application isolation, property testing, mutation testing, real-service E2E, and flaky lifecycle tests. Use nest-boot-module-design for scaffolding a package and nest-boot-graphql for designing GraphQL operations.
---

# Nest Boot testing

## Plan around observable behavior

1. Read the changed public entry points and neighboring tests. State the invariant, the smallest input that could break it, the observable outcome, and the package that owns it. For example, a refused reservation leaves the balance unchanged.
2. Choose the cheapest boundary that can disprove the claim. Keep one authoritative example per behavior. Add a consumer test when crossing a package boundary introduces another failure mode. See [GraphQL contracts](references/graphql-contracts.md) for a worked package map.
3. For a bug, run the focused test against the original implementation first. Check that the assertion fails for the intended reason. Fix the implementation and rerun. For a reorganization, capture the original results, preserve the assertions, and repeat under the same service configuration. Split unrelated assertions into independently runnable cases.
4. When the implementation already passes, verify that the test would catch a plausible mistake using a temporary change in an isolated copy if useful. Never overwrite a contributor's changes. Record any unverified assumptions.

For the full diagnosis and repair workflow, use [nest-boot-bugfix](../nest-boot-bugfix/SKILL.md).

## Choose a test boundary

| Question                                                                  | Location                                 | Evidence                                       |
| ------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------- |
| Does a public TypeScript signature reject invalid input?                  | `src/*.spec-d.ts` beside the source      | Package `typecheck`, including negative cases  |
| Does a rule, transformation, or calculation hold?                         | `src/*.spec.ts` or `src/*.topic.spec.ts` | Vitest unit tests with direct inputs           |
| Does Nest wire these providers, decorators, and schema features together? | `test/integration/*.spec.ts`             | Real DI graph in process, no network services  |
| Does the application work through its entry point or a real backend?      | `test/e2e/*.spec.ts`                     | HTTP, SSE, CLI, Vite, Redis, PostgreSQL, or S3 |

Keep fixtures close to the suites using them. Extract a fixture when setups share a lifecycle. Keep the inputs and expected results visible in each test.

## Use @nestjs/testing for container behavior

- Import `Test` from `@nestjs/testing`. Start with `Test.createTestingModule({ imports, providers })`. Apply `.overrideProvider(token).useValue(fake)` before `.compile()` only for unrelated collaborators. Keep registration, guards, and providers under test real.
- Compilation builds the dependency graph. Await `moduleRef.init()` for lifecycle hooks. For HTTP or SSE, create an app with `moduleRef.createNestApplication()` and await `app.init()` instead. Close the owner in `finally` or an awaited teardown, including on initialization errors. See `packages/graphql/test/integration/resolver-registration.spec.ts`.
- For isolation, build A and B with conflicting settings in one process. Inspect both after B initializes. Reversing the order can expose a first-registration-wins bug. Avoid resetting modules between builds.
- Coordinate a disconnect or cancellation with an observable event or a deferred promise. Assert both the response and the relevant side effect, such as a released iterator or an unchanged balance. Restore clocks, mocks, and service data.

## Use fast-check for families of inputs

Prefer explicit examples for a few named cases. Choose properties for combinations or sequences with a simple independent oracle. Keep `fast-check` a development dependency of the package using it.

- With fast-check v5 use `import * as fc from "fast-check"` and `await fc.assert(fc.property(arbitrary, async (input) => { ... }))`. Bound sizes and depth. Generate valid inputs directly so shrinking preserves the behavior of interest.
- Calculate expectations with a small model or an equivalent public request. For example, compare repeated selections with their merged form or check a driver against a two-client balance model. Avoid computing expected values with the production helper.
- Reset state per generated case. Prefer pure properties for large input spaces. Bound real-service runs and use unique keys. Keep deterministic examples for important boundaries.
- On failure, record the counterexample, seed and path. Replay with the reported `{ seed, path }` in the assertion options on the same version. Preserve the smallest meaningful example, remove temporary replay options, and rerun with fresh generation.

### Choose a generator that can expose the failure

- For a race, use `fc.scheduler()` to control when individual promises resolve. Record observable events and check the outcome against their order. Keep a known bad schedule as an `fc.schedulerFor(...)` example. Use explicit synchronization for real sockets and timers outside the scheduler.
- For state shared across operations, use `fc.commands()` with `fc.asyncModelRun()`. Compare the real result and side effects with a small model after each step. A bounded array is sufficient for an unconditional sequence of inputs.
- For recursive structures, use `fc.letrec()` with a terminating first branch in `fc.oneof({ maxDepth }, ...)`. Bound fan-out too. Generate a valid input and a simple expected result together.

## Mutation testing

Use targeted mutation testing when a plausible algorithm or state transition error could survive ordinary examples. Keep it optional for simple wiring and straightforward fixes.

1. Run the unmodified focused suite and confirm it passes. Work in a disposable copy with the same dependencies. Verify the test imports the changed source or rebuild the affected export.
2. Change one decision at a time. For example, change `nextAvailable < 0` to `nextAvailable <= 0`, update the balance on a rejected debit, or choose the cheapest concrete GraphQL branch. Never commit the mutant.
3. Run the same check. A meaningful assertion failure **kills** the mutant. Compilation errors, timeouts, missing services and unrelated failures are inconclusive. For a **survivor**, check whether it changes observable behavior and whether the test actually executed the mutated path.
4. If an observable change escaped, add the smallest distinguishing example or strengthen the independent model. For the balance boundary, reject a debit of five with four available, then spend exactly four. An equivalent mutant needs no artificial assertion.
5. Remove each change before trying the next one. Confirm the clean implementation passes again. Report the altered decision, detecting test and any surviving or inconclusive cases. A few manual checks provide evidence only for the selected decisions.

For packages with a `test:mutation` script, run `pnpm --filter @nest-boot/graphql-rate-limit test:mutation` with the package name adjusted. The root `stryker.config.mjs` selects Vitest unit tests and mutates `src/**/*.ts`, excluding `*.spec.ts` and `*.spec-d.ts`. Each participating package re-exports the root configuration. Override `mutate` only when a package needs a different scope. Inspect `reports/mutation/mutation.html` inside the package and review survivors individually. Use `--force` after dependency or configuration changes, since Stryker can reuse local results across those changes.

If a lifecycle hook has no unit coverage, target the smallest integration or E2E suite that actually drives it. Pass both `--mutate` and `--testFiles` for this run. Keep the shared default limited to unit tests. See [GraphQL contracts](references/graphql-contracts.md) for examples.

## Verify from the repository root

Replace the package and file with the affected owner. Rebuild workspace dependencies when their exported code changes.

```bash
pnpm turbo run build --filter=@nest-boot/graphql-rate-limit...
pnpm --filter @nest-boot/graphql-rate-limit exec vitest run test/integration/operation-complexity.spec.ts
pnpm --filter @nest-boot/graphql-rate-limit typecheck
pnpm --filter @nest-boot/graphql-rate-limit test:cov
```

Check that the intended cases actually ran. Report failed or skipped boundaries, required services, and any missing reproduction. Coverage helps locate untested branches. A green exit with zero matching cases provides no evidence.
