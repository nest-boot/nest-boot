# GraphQL test ownership

Start with the package whose public behavior changed. Add a second layer only for a distinct integration risk.

| Package under `packages/` | What could break                                                          | Smallest useful observation                                                                                    |
| ------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `graphql`                 | Metadata leaks between applications, errors leak through a transport      | Compile two schemas in one process. Exercise the final JSON or SSE response for transport policy.              |
| `graphql-rate-limit`      | Aliases, abstract types or argument preparation change the charged amount | Compare cost with a tiny independent model. Check reservation and settlement through the actual operation.     |
| `graphql-connection`      | Two order inputs share sortable fields                                    | Compare the generated enums and their parsed values.                                                           |
| `graphql-logger`          | An operation is logged twice or lacks an identity                         | Observe logger assignment on a real query and a subscription with multiple events.                             |
| `auth`                    | A disabled feature still contributes permissions                          | Inspect the enabled and disabled applications' schemas. Keep payload shape checks in schema integration tests. |
| `custom-field`            | An owner registered by another application becomes selectable             | Inspect enum members and execute a valid and invalid input against the schema.                                 |
| `custom-view`             | A role or resource from another application passes validation             | Compare the registry and schema with both applications alive.                                                  |
| `file`                    | A disabled file scope still exposes operations                            | Inspect the registered query and mutation names. Exercise storage separately against S3.                       |
| `job-history`             | A queue status fails to serialize after registration                      | Inspect the application's status enum and exercise the history query.                                          |
| `eslint`                  | An enum declaration bypasses the description rule                         | Pair a valid and invalid source example in RuleTester.                                                         |
| `vite`                    | A hot reload leaves old fields or enum members visible                    | Edit and revert a real Vite fixture. Query the active schema after each reload.                                |

## Core operation matrix

Treat one Query, one Mutation or one accepted Subscription event as the unit of accounting. A subscription also owns a longer-lived source and resolver. Use `it.each` when cases share the same assertion. Keep cancellation and overlapping work in separate tests with explicit synchronization.

The suites below live in `packages/graphql/test/e2e` and `packages/graphql-rate-limit/test/e2e`. Names omit `.spec.ts`.

| Boundary                  | What to verify                                                                                                                                                                         | Suite                                                            |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Admission                 | A context failure or plugin response leaves the source unopened. Rejection before or after argument preparation cannot debit or write.                                                 | GraphQL `operation-boundaries`, rate limit `operation-rejection` |
| Preparation               | Invalid variables preserve Yoga errors. Price effective arguments before any mutation write and again for each event.                                                                  | Rate limit `operation-validation`, `expanded-args-cost`          |
| Reservation and execution | Reserve once for accepted work. Filtered events cost nothing. A blocked event must not reach the resolver.                                                                             | Rate limit `subscription-cost`                                   |
| Settlement                | Check one debit and at most one refund per operation or event. Underestimates never trigger another debit. Errors keep the reservation. Compare `extensions.cost` with driver updates. | Rate limit `subscription-cost`, `settlement`                     |
| Error visibility          | Compare HTTP and SSE. Production masks internal details. Debug exposes the resolver message. Both preserve explicit business error codes.                                              | GraphQL `yoga-request`, `operation-boundaries`                   |
| Resolver identity         | Run two streams with multiple events. A singleton is shared. Request and transient instances stay with their own subscription across filtering and resolution.                         | GraphQL `subscription-context`                                   |
| Completion                | Complete the stream once on source completion or failure. Late fields cannot reprice a finished query or run children against the next event.                                          | GraphQL `operation-boundaries`, rate limit `late-fields`         |
| Backpressure              | Stall the HTTP writer and check bounded read-ahead, ordered resume and source cleanup on disconnect.                                                                                   | GraphQL `subscription-backpressure`                              |
| Cancellation              | Disconnect during preparation, debit or resolution. Release the iterator and check which operations already started and which points remain charged.                                   | Rate limit `subscription-cancellation`                           |

Run `pnpm --filter @nest-boot/graphql --filter @nest-boot/graphql-rate-limit test:cov` after building dependencies (defaults to socketless `memory://` via `ConfigService.get("REDIS_URL", "memory://")`, or pass an isolated `REDIS_URL` to test against a live Redis server). Keep cost properties and arithmetic boundaries in unit tests. The Stryker task runs unit tests only. Check surviving lifecycle mutations against the relevant E2E suite before adding another test.

## Targeted lifecycle checks

- In `graphql/src/utils/create-async-iterator.util.spec.ts`, schedule source reads, filter completion and cancellation. A filter that finishes after cancellation must never deliver the event. The source closes once.
- In `graphql/test/integration/operation-plugin.spec.ts`, run Yoga in process to verify instance-local validation and cleanup during subscription setup. Keep transport backpressure in E2E.
- In `graphql-rate-limit/test/e2e/settlement.spec.ts`, model one client balance across queries, mutations and events. Use a fresh client for each sequence and freeze time so refills cannot hide debit errors.
- In `graphql-rate-limit/test/integration/operation-cost.spec.ts`, generate bounded nested selections. A repeated fragment shares a response key while a distinct active alias incurs its own cost.

Run a focused mutation check after building workspace dependencies. Confirm that the initial run selected the intended tests before interpreting survivors.

```bash
pnpm --filter @nest-boot/graphql exec stryker run --force --mutate 'src/utils/operation-plugin.util.ts' --testFiles 'test/integration/operation-plugin.spec.ts'
pnpm --filter @nest-boot/graphql-rate-limit exec stryker run --force --mutate 'src/graphql-rate-limit.plugin.ts' --testFiles 'test/e2e/subscription-cost.spec.ts'
```

## Focused checks

Run `pnpm turbo run test:mutation --filter=@nest-boot/graphql` to build the runtime and run Stryker. The schema builder and Yoga integration live under `src` and use the same mutation scope as the rest of the package. Use the matrix above to check paths exercised only through integration and E2E suites. For property tests, see `prepare-query-schema.util.spec.ts` for aliases sharing a nested input and `to-graphql-request-error.util.spec.ts` for the boundary between client and server errors.

- Run `pnpm --filter @nest-boot/auth test:integration` for schema contracts without starting the full service stack.
- Run `pnpm --filter @nest-boot/graphql-rate-limit exec vitest run test/e2e/rate-limit-driver.contract.spec.ts` (uses `memory://` by default or an explicit `REDIS_URL`). Verify both memory and Redis cases ran. The memory case alone cannot prove Redis atomicity.
- Run `pnpm --filter @nest-boot/vite exec vitest run test/e2e/graphql-hmr.spec.ts` for Vite reload behavior.

Use `packages/graphql-rate-limit/src/drivers/memory-graphql-rate-limit.driver.spec.ts` for bounded stateful properties and `packages/graphql-rate-limit/test/e2e/prepared-arguments.spec.ts` for equivalent literal and variable requests. Keep service credentials outside fixtures.
