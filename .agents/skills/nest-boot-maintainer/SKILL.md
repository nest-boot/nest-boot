---
name: nest-boot-maintainer
description: Classify @nest-boot/* contribution ownership, design hard vs. soft constraints across TypeScript types, fail-fast runtime guards, @nest-boot/eslint rules, AGENTS.md, and official docs, and author or maintain .agents/skills/* AI agent skills in the unified nest-boot/nest-boot repository. Use when triaging recurring AI agent footguns, deciding whether a convention belongs in ESLint/types/runtime vs. skills/docs, preparing sanitized Issues or PRs with Vitest tests and Changesets, or validating .agents/skills/*, snippets, and README tables.
---

# Nest Boot Maintainer (Packages, Docs & `.agents/skills`)

`nest-boot/nest-boot` is the single upstream repository for `@nest-boot/*` runtime packages (`packages/*`), official bilingual documentation (`apps/docs/`), full-stack reference examples (`examples/*`), and official AI Agent Skills (`.agents/skills/*`). The legacy `nest-boot/skills` repository is deprecated and consolidated here.

## Authorization & Safety Boundaries

- Read-only diagnosis, source/test inspection, duplicate Issue/PR search, local code/skill edits, and local validation are allowed within the user's requested scope.
- **Explicit user authorization is required** before creating a GitHub Issue, pushing a branch, opening or updating a PR, or merging. Saying "submit an Issue/PR" authorizes that specific action, not automatic merging or npm publication.
- Never push directly to `main`, overwrite unrelated worktrees, or commit `.env` files, credentials, customer data, private URLs, or unsanitized production logs.
- Suspected security vulnerabilities or credential exposures must stop public filing immediately and follow `SECURITY.md` private vulnerability reporting.

## Core Engineering Principle: The Enforcement Pyramid

Whenever a recurring developer or AI agent mistake surfaces, push the invariant down to the **lowest deterministic layer** rather than defaulting to prose warnings (see [Diagnosis, Enforcement Pyramid & Ownership Routing](references/diagnosis-and-routing.md)):

1. **Compile-time types (`*.spec-d.ts`) & fail-fast runtime guards first**: Eliminate illegal call shapes via narrow TypeScript signatures/overloads, and throw deterministically during module configuration/startup instead of silently ignoring misordered lifecycle calls.
2. **Deterministic `@nest-boot/eslint` rules (`--fix` + JIT prompts) over prose**: Enforce mechanically detectable architecture, decorator, and import rules in `@nest-boot/eslint`. Seal adjacent low-resistance escape hatches (such as `utils/`, `types/`, or `schemas/` when `max-lines` or layer rules apply backpressure), and write every diagnostic as **`[What is forbidden] + [Why] + [Exact canonical fix]`**.
3. **Lean soft constraints (`AGENTS.md`, `.agents/skills/*`, `apps/docs/`, `examples/*`)**: Reserve skills and docs for cross-layer semantic contracts that static analysis cannot decide (RLS session variables, CASL instance vs. class checks, transactional S3/custom-field lifecycles, data-safe migrations). Keep root `AGENTS.md` `<= 120` lines strictly as a routing map, and keep every example/doc/skill snippet 100% clean (`pnpm skills:check`) because existing code is the highest-weight few-shot context.

## Workflow A: `@nest-boot/*` Framework & Documentation Contributions

1. **Reproduce & classify ownership**: Record exact `@nest-boot/*` package versions (`pnpm-lock.yaml` / `pnpm why`), Node.js/pnpm/NestJS/peer versions, minimal sanitized reproduction, actual vs expected behavior, and verify against current `main`. Read [Diagnosis, Enforcement Pyramid & Ownership Routing](references/diagnosis-and-routing.md) to choose the right enforcement layer and separate framework bugs, hard-constraint candidates, docs gaps, skill guidance gaps, consumer misuse, and upstream peer issues.
2. **Search duplicates**: Search open and closed Issues and PRs in `nest-boot/nest-boot` by package name, error message, and root cause before filing new items.
3. **Implement minimal root-cause fix**:
   - Branch from up-to-date `origin/main` (using an isolated worktree if the checkout is dirty).
   - Follow `@nest-boot/eslint/library` in `packages/*` (`src/index.ts`, `src/<name>.module.ts`, `src/<name>.module-definition.ts` using `ConfigurableModuleBuilder` `.setClassMethodName("forRoot").build({})` when `{}` is a valid default so zero-arg `.forRoot()` works in `AppModule`, role folders `types/`, `interfaces/`, `enums/`, `utils/`, `decorators/`, `factories/`, strict JSDoc `@param`/`@returns`/`@template`/`@throws {ErrorType}`).
   - For a concrete defect, follow [nest-boot-bugfix](../nest-boot-bugfix/SKILL.md) to verify the regression before changing the implementation. See [nest-boot-testing](../nest-boot-testing/SKILL.md) for test design and execution.
   - Update `src/index.ts` exports, bilingual tutorials in `apps/docs/content/docs/`, and matching `.agents/skills/*` guidance whenever public APIs or recommended patterns change.
   - Add a Changeset (`pnpm changeset`) for publishable `packages/*` changes (or `pnpm changeset --empty` when explicitly needed for non-release changes).
4. **Verify against CI**: Follow [Repository & Skill Validation Workflow](references/repository-workflow.md) and report honest command results (explicitly listing any service-dependent E2E checks skipped due to unavailable local PostgreSQL/Redis/S3/Mailpit).

## Workflow B: `.agents/skills/*` Maintenance & Consumer Incubation

1. Edit `.agents/skills/<name>/` on a feature branch. In a consumer project, first save the installed copy and `skills-lock.json` (or record its absence). Upstream only the reusable, sanitized diff.
2. Verify guidance against the target package's exports and tests. Check `main` separately for unpublished changes. Keep decisions in `SKILL.md`, details in linked references, and at least two realistic prompts with observable expectations in `evals/evals.json`.
3. **You must use `skill-creator` when creating or substantially restructuring a skill.** For these changes and trigger edits, follow [Skill evaluation and migration](references/skill-evaluation.md) for paired runs. Use its migration checklist for splits, renames, removals, and post-merge consumer sync.
4. For small corrections, static checks suffice. Run `pnpm skills:readme` when the generated table changes, then `pnpm skills:check` and `pnpm format:check` for all edits. These checks validate eval definitions without running the prompts.

## References

- [Diagnosis, Enforcement Pyramid & Ownership Routing](references/diagnosis-and-routing.md) — Choosing between TypeScript types, fail-fast runtime guards, `@nest-boot/eslint` rules, docs, and `.agents/skills`, sealing backpressure escape hatches, writing JIT diagnostics, and routing upstream vs. consumer ownership.
- [Repository & Skill Validation Workflow](references/repository-workflow.md) — Exact CI commands, `@nest-boot/eslint/library` package rules, Changesets, and `scripts/update-readme.mjs` / `scripts/validate-skills.mjs` usage.
