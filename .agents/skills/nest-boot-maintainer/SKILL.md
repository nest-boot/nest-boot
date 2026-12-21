---
name: nest-boot-maintainer
description: Classify @nest-boot/* contribution ownership, design hard vs. soft constraints across TypeScript types, fail-fast runtime guards, @nest-boot/eslint rules, AGENTS.md, and official docs, and author or maintain .agents/skills/* AI agent skills in the unified nest-boot/nest-boot repository. Use when triaging recurring AI agent footguns, deciding whether a convention belongs in ESLint/types/runtime vs. skills/docs, preparing sanitized Issues or PRs with Vitest tests and Changesets, or validating .agents/skills/*, snippets, and README tables.
---

# Nest Boot maintainer

Maintain packages, bilingual docs, examples and official skills together in `nest-boot/nest-boot`. The separate `nest-boot/skills` repository is retired.

## Authorization and safety

Keep local investigation and validation within the requested scope. Obtain explicit authorization before filing GitHub issues, pushing, opening or updating PRs, or merging. PR authorization does not include merging or publishing. Never push directly to `main` or overwrite unrelated work. Keep `.env` files, credentials, customer data, private URLs and unsanitized logs out of commits and reports. Route suspected vulnerabilities privately through `SECURITY.md`.

## Choose where to enforce a rule

Use the [ownership guide](references/diagnosis-and-routing.md) for recurring mistakes. Express invalid call shapes in types, check runtime configuration at startup and use ESLint for mechanically detectable patterns. Pair each rule with regression tests and a diagnostic stating the violation, consequence and exact fix. Include a Changeset for ESLint package changes. Keep `AGENTS.md` a routing map of at most 120 lines.

## Framework and documentation changes

1. Record the revision, package and peer versions, sanitized reproduction and expected behavior. Verify against current upstream when relevant. Search open and closed issues and PRs before filing.
2. Work on an isolated branch. Follow the [bug fix workflow](../nest-boot-bugfix/SKILL.md) for confirmed defects and [testing guide](../nest-boot-testing/SKILL.md) for coverage.
3. Coordinate public exports, examples, paired `*.mdx` and `*.zh-Hans.mdx` pages, and affected guidance. Add a Changeset for publishable package changes.
4. Follow [repository verification](references/repository-workflow.md). Report results and any service-dependent checks skipped.

## Skill maintenance

- Verify guidance against the target exports and tests. Distinguish released behavior from unpublished changes. In a consumer, preserve installed files and `skills-lock.json` before editing. Upstream only reusable, sanitized guidance.
- Keep decisions and pitfalls in `SKILL.md`. Link detailed examples on demand. Omit rules already enforced by types or lint. Aim for 1,500 tokens or fewer and review files above 2,000 for material to move or remove.
- Keep at least two realistic prompts with observable expectations in `evals/evals.json`. Use `skill-creator` for new skills or substantial restructuring. For these changes and trigger edits, follow [paired evaluation and migration](references/skill-evaluation.md), including splits, removals and authorized consumer sync.
- Run `pnpm skills:readme`, `pnpm skills:check` and `pnpm format:check`. Static checks do not run prompts.
- After merge, [sync authorized consumers](references/skill-evaluation.md#migrate-published-skills) with `npx skills add https://github.com/nest-boot/nest-boot`. Compare installed files with the merged source and verify `skills-lock.json`.
