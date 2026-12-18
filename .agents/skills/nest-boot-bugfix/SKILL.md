---
name: nest-boot-bugfix
description: Reproduce, diagnose, and fix a concrete Nest Boot v8 defect or code review finding. Use when observed behavior violates a contract, a regression needs a root-cause fix, or a review finding needs executable evidence before changing runtime code. Use nest-boot-testing for test design alone and nest-boot-maintainer for release, documentation, and contribution workflows.
---

# Nest Boot bug fixes

Turn a reported failure into a durable, runnable check in the package that owns the behavior. Keep the fix proportional to the evidence.

## From finding to verified fix

1. **Locate the failure.** Capture the smallest sanitized input, preconditions, expected result, observed result, and affected package. Identify the first boundary where behavior diverges. Check the actual revision and workspace builds. Treat a review finding as a hypothesis until reproduced.
   - When reproducing a failure with noisy logs, [filter the raw output](../nest-boot-logger/references/usage.md#filter-development-logs) by level or `context` before formatting it. To hide bulky fields while keeping the events, pass the field names to `pino-pretty` in one `--ignore` option. Keep warnings and errors from other modules. Check the unfiltered stream and the logger threshold before concluding that a code path never ran.
2. **State the invariant.** Describe the public behavior that must hold across inputs or lifecycle transitions. Include observable side effects. For example, a rejected debit leaves the balance unchanged and a debit equal to the remaining balance succeeds. Resolve ambiguous product policy before encoding it as a test.
3. **Check the design.** Trace who owns the state, how long it lives, and which paths can change it. Can a single owner, a narrower type, or removing duplicate work make the bad state impossible? Prefer that small change when it preserves the public contract. Avoid new registries, fallback paths, or runtime checks without a demonstrated need.
4. **Write the regression first.** Follow [nest-boot-testing](../nest-boot-testing/SKILL.md) to exercise the smallest real boundary. Start with the concrete failure. Add a bounded property when many combinations or operation sequences can violate the same invariant. Keep the expected result independent of the implementation.
5. **Verify the original fails.** Run the focused test against the affected implementation. Check the failure message, the selected test count, and whether the real path executed. A stale build, missing service, or setup error cannot confirm the finding. If the original passes, revisit the hypothesis and environment. If the original revision is unavailable, report that gap. A synthetic mutant alone cannot demonstrate a historical bug.
6. **Fix the cause.** Change the owning layer and preserve unrelated behavior. Keep the regression assertion intact. When removing a failure mode by design, keep a public behavior test or a compile-time rejection test that exercises the new boundary.
7. **Verify the fix.** Rebuild affected exports, rerun the same check, then cover the closest unaffected case and relevant consumers. For complex algorithms or shared state, consider [targeted mutation testing](../nest-boot-testing/SKILL.md#mutation-testing). Leave the original regression in the suite. Report the invariant, cause, failing and passing evidence, runnable command, and any unverified cases.

For multiple findings, repeat the loop per independent cause. Combine cases only when they establish the same invariant. Use [nest-boot-maintainer](../nest-boot-maintainer/SKILL.md) for contribution and release checks when applicable.

## Example of a review finding

Two applications in one process declare different members of the same GraphQL enum. The first application's schema must remain stable after the second initializes. Check ownership of enum definitions before adding cleanup hooks. Build both applications in the same process and query both after startup. Swapping their startup order checks whether the first or last registration wins. A test that resets the module cache between builds would hide the failure.
