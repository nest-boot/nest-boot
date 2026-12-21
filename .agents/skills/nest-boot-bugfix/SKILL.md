---
name: nest-boot-bugfix
description: Reproduce, diagnose, and fix a concrete Nest Boot v8 defect or code review finding. Use when observed behavior violates a contract, a regression needs a root-cause fix, or a review finding needs executable evidence before changing runtime code. Use nest-boot-testing for test design alone and nest-boot-maintainer for release, documentation, and contribution workflows.
---

# Nest Boot bug fixes

## From finding to verified fix

1. Reproduce the smallest sanitized case on the affected revision. Trace the first boundary where behavior diverges. For noisy output, [filter raw logs](../nest-boot-logger/references/usage.md#filter-development-logs) before formatting. Use `pino-pretty --ignore` to hide fields while retaining events. Check the logger threshold before inferring that code never ran.
2. State the violated public invariant, including side effects. Resolve ambiguous policy before encoding it. Identify who owns the state, how long it lives and which paths can change it. Consider whether a single owner or narrower API eliminates the failure.
3. Write a focused [regression test](../nest-boot-testing/SKILL.md) before fixing the cause. Add a bounded property when many inputs can violate the same invariant. Use an independent oracle.
4. Run against the affected implementation. Confirm the test count, exercised path and expected failure. If it passes, revisit the hypothesis and the build. Setup errors and synthetic mutants cannot establish a historical failure. Report an unavailable original revision.
5. Fix the owning layer. Keep the assertion intact. Rebuild exports, repeat the check and cover the nearest unaffected case and relevant consumers. For complex logic, try a [targeted mutation](../nest-boot-testing/SKILL.md#mutation-testing), such as removing a settlement guard. Confirm the regression test catches it.
6. Keep the regression. Report the invariant, cause, runnable command, before and after results, and gaps. Repeat per independent cause. Follow [maintainer guidance](../nest-boot-maintainer/SKILL.md) for delivery.

## Example of a review finding

If one application's enum changes after a second app starts, inspect the lifetime of the definitions. Build both in one process and inspect both schemas after initialization. A module reset between builds would hide the failure.
