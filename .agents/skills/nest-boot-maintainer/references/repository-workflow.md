# Repository & Skill Validation Workflow

## 1. Focused Package Verification

Confirm available scripts in `packages/<pkg>/package.json` first (`pnpm --filter @nest-boot/<pkg> run`), then run targeted checks:

```bash
pnpm turbo run build --filter=@nest-boot/<pkg> --force
pnpm turbo run typecheck --filter=@nest-boot/<pkg>
pnpm turbo run lint --filter=@nest-boot/<pkg>
pnpm --filter @nest-boot/<pkg> test
```

Rebuild changed exports before CLI or consumer tests that load `dist/`. See [test boundaries](../../nest-boot-testing/SKILL.md) for choosing suites.

## 2. Full Pull Request CI Matrix

Use `.github/workflows/verify.yml` for the current service setup and sharding. Run these checks locally as applicable.

```bash
pnpm build:packages --force
pnpm build:apps
pnpm build:examples
pnpm typecheck
pnpm format:check
pnpm lint
pnpm skills:check
pnpm --filter @nest-boot/project-manager test:e2e:coverage
pnpm test:cov
```

When `apps/docs/` changes, also run:

```bash
pnpm --filter @nest-boot/docs typecheck
pnpm --filter @nest-boot/docs lint
pnpm build:docs
```

When `apps/project-manager/`, `examples/` or their shared dependencies change, also run the affected suites below. Project Manager reports separate server and web Vitest coverage. Playwright runs full-stack flows. When changing discovery, compare `pnpm exec vitest list --filesOnly apps/project-manager/` with `pnpm --filter @nest-boot/project-manager exec vitest list --filesOnly`. Both should list the same five projects. Check their files together with `pnpm --filter @nest-boot/project-manager exec playwright test --list` against the tracked specs as in CI.

```bash
pnpm --filter @nest-boot/example-tanstack-start test:e2e
pnpm --filter @nest-boot/project-manager test:server:cov --maxWorkers=1
pnpm --filter @nest-boot/project-manager test:web:cov
pnpm --filter @nest-boot/project-manager test:e2e
```

## 3. Skills and docs

Run `pnpm skills:readme` to sync the generated table. Run `pnpm skills:check` for skill structure, eval definitions, routing links, generated README, bilingual docs parity and fenced code examples. It checks syntax and exports but cannot prove type correctness or runtime behavior. Reserve `snippet-check=false` for intentionally invalid examples.

## 4. Commit, Changeset & PR Hygiene

- Run `git diff --check` and `git status --short` before committing.
- Use Conventional Commit titles (`feat(database): ...`, `fix(auth): ...`, `docs(skills): ...`); PR titles are validated by `commitlint`.
- Add a Changeset (`pnpm changeset`) for publishable `packages/*` changes; pure docs, example, test, or `.agents/skills/*` improvements do not require a package version bump.
