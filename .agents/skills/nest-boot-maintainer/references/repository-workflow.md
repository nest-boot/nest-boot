# Repository & Skill Validation Workflow

## 1. Focused Package Verification

Confirm available scripts in `packages/<pkg>/package.json` first (`pnpm --filter @nest-boot/<pkg> run`), then run targeted checks:

```bash
pnpm turbo run build --filter=@nest-boot/<pkg> --force
pnpm turbo run typecheck --filter=@nest-boot/<pkg>
pnpm turbo run lint --filter=@nest-boot/<pkg>
pnpm --filter @nest-boot/<pkg> test
```

- Each package defines `unit`, `integration`, and `e2e` projects in `vitest.config.ts` (Vitest 5.1 + Vite 8.3 + TypeScript 6.0; V8 coverage uses `autoAttachSubprocess: true`).
- Always rebuild affected packages before running `test:e2e` or example checks because CLI subprocesses and consumer suites import compiled `dist/` outputs.
- Source JSDoc comments must pass `eslint-plugin-jsdoc` `flat/recommended-typescript-error`: use `@param`, `@returns`, `@template` for generics, and `@throws {ErrorType}` without TypeScript type annotations inside JSDoc tags.

## 2. Full Pull Request CI Matrix

`.github/workflows/verify.yml` runs:

```bash
pnpm build:packages --force
pnpm build:examples
pnpm typecheck
pnpm --filter @nest-boot/example-project-manager typecheck
pnpm format:check
pnpm lint
pnpm skills:check
pnpm --filter @nest-boot/example-project-manager test:e2e:coverage
pnpm test:cov
```

When `apps/docs/` changes, also run:

```bash
pnpm --filter @nest-boot/docs typecheck
pnpm --filter @nest-boot/docs lint
pnpm build:docs
```

When `examples/` or shared packages used by examples change, also run:

```bash
pnpm --filter @nest-boot/example-project-manager test:server:e2e
pnpm --filter @nest-boot/example-project-manager test:web:cov
pnpm --filter @nest-boot/example-project-manager test:e2e
```

## 3. Skill & Docs Snippet Tooling (`scripts/update-readme.mjs`, `scripts/validate-skills.mjs` & `scripts/validate-snippets.mjs`)

- **Regenerate root `README.md` skills table** (formats with Prettier automatically):
  ```bash
  pnpm skills:readme
  # or: node .agents/skills/nest-boot-maintainer/scripts/update-readme.mjs
  ```
- **Validate all `.agents/skills/*` directories, `README.md` sync, bilingual docs parity, and code snippets**:
  ```bash
  pnpm skills:check
  # or: node .agents/skills/nest-boot-maintainer/scripts/validate-skills.mjs
  # standalone snippet & docs check: node .agents/skills/nest-boot-maintainer/scripts/validate-snippets.mjs
  ```
  Checks enforced by `validate-skills.mjs` and `validate-snippets.mjs`:
  1. Every `.agents/skills/<dir>/` contains `SKILL.md` (`<= 500` lines) with valid YAML frontmatter (`name === <dir>`, lowercase `kebab-case`, non-empty `description <= 1024` chars without `<` or `>`).
  2. All `SKILL.md` and `references/*.md` files have balanced code fences, no trailing whitespace, valid relative file links, and every `references/*.md` file is linked from its `SKILL.md`.
  3. Every skill has `evals/evals.json` (`skill_name === name`, `>= 2` realistic test cases with unique positive integer `id`, `prompt`, `expected_output`, safe `files`, and non-empty `expectations`).
  4. Root `README.md` table between `<!-- BEGIN GENERATED SKILLS -->` and `<!-- END GENERATED SKILLS -->` matches all `.agents/skills/*/SKILL.md` descriptions, and root `AGENTS.md` stays within its `<= 120`-line routing-map budget with valid links to every `.agents/skills/<name>/SKILL.md`.
  5. Every English `apps/docs/content/docs/<slug>.mdx` and `meta.json` has a matching `<slug>.zh-Hans.mdx` and `meta.zh-Hans.json` (and vice versa), with balanced fences and zero trailing whitespace.
  6. Every fenced TypeScript/JavaScript snippet across `.agents/skills/**/*.md` and `apps/docs/content/docs/**/*.mdx` parses without TypeScript syntax errors, imports only real `@nest-boot/*` entrypoints and exported symbols, uses explicit runtime extensions (`.js`, `.json`, etc.) on relative/`@/` imports, obeys `Logger` message-first call conventions, and passes all non-type-checked `@nest-boot/eslint` AST rules (use `snippet-check=false` in a fence header only for intentional anti-pattern blocks).

## 4. Commit, Changeset & PR Hygiene

- Run `git diff --check` and `git status --short` before committing.
- Use Conventional Commit titles (`feat(database): ...`, `fix(auth): ...`, `docs(skills): ...`); PR titles are validated by `commitlint`.
- Add a Changeset (`pnpm changeset`) for publishable `packages/*` changes; pure docs, example, test, or `.agents/skills/*` improvements do not require a package version bump.
