# Full-stack Playwright tests

Place full-stack tests in `web/test/e2e/**/*.spec.ts` so Playwright, TypeScript and ESLint
cover the same test files. Run `pnpm test:e2e` from `apps/project-manager` to start the built application
and exercise it in Chromium. To run a single flow, use
`pnpm test:e2e web/test/e2e/cycles.spec.ts`. For server API tests, see
[verification](../../../README.md#verification).

## Functional coverage

Update `coverage.json` when adding, changing or intentionally leaving a flow
uncovered. The matrix measures user flows. Vitest reports source coverage.

Run the report with:

```bash
pnpm --filter @nest-boot/project-manager test:e2e:coverage
```

Status meanings:

- `covered`: the current Playwright suite exercises the flow end to end.
- `partial`: part of the flow is exercised, but important variants are missing.
- `missing`: the flow is expected or planned, but no e2e coverage exists yet.

Use `--fail-on-missing` later if CI should block on uncovered functional gaps:

```bash
pnpm --filter @nest-boot/project-manager test:e2e:coverage -- --fail-on-missing
```
