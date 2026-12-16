# Migrations & Provider-Neutral Schemas

## CLI registration

- Register entities using repository providers or `DatabaseModule.forFeature()` / `forFeatureAsync()`. Entity directories are not scanned by default.
- In `src/cli.ts`, register `DatabaseModule.forFeature({ migrationsList })` alongside `AppModule`. In Vite projects use eager `import.meta.glob()` on `./database/migrations/Migration*.ts` and exclude `*.d.ts` declarations. Sort by filename and pass `{ name, class }` entries to keep names stable. See `examples/project-manager/src/cli.ts`.
- New files are picked up on the next source invocation. Rebuild before deploying. Use explicit class imports in projects without Vite.

## Migration Workflow

1. **One-time RLS role bootstrap**:
   Run `pnpm exec nb database migration init` on a new PostgreSQL project to create `Migration00000000000000` (`anonymous` and `authenticated` `NOLOGIN NOINHERIT` roles and default privileges). Do not edit generated schema migrations to alter database roles or grants; keep handwritten SQL in dedicated migrations created with `nb database migration create --blank --name <purpose>`.
   When consolidating application schema migrations, keep `Migration00000000000000` separate and run it before the consolidated schema migration.
2. **Schema evolution**:
   Edit entity/policy decorators, then run:
   ```bash
   pnpm exec nb database migration create
   pnpm exec nb database migration up
   pnpm exec nb database migration check
   ```
3. **Verification**:
   - Inspect generated SQL before committing: confirm renames use `RENAME COLUMN` / `RENAME TABLE` instead of destructive `DROP` + `ADD`, verify partial unique indexes, `CHECK` constraints, foreign-key `ON DELETE` rules, and RLS `CREATE POLICY` / `ENABLE ROW LEVEL SECURITY` statements.
   - Commit both the migration file under `src/database/migrations/` and the updated `.snapshot-*.json`.
   - Test `up -> check -> down -> up` against a disposable PostgreSQL instance whenever `down()` rollback safety matters.

## Provider-Neutral Persistence Modeling

When persisting resources backed by third-party providers (OAuth, payment gateways, LLM models, storage backends):

- Store a provider discriminator (`provider: string`) alongside the external identifier (`externalId: string`) with `@Unique({ properties: ["provider", "externalId"] })`, rather than baking a single vendor's column names into core domain tables.
- Separate catalog definitions (available plans/models) from tenant bindings/instances, and put vendor-specific raw payloads in typed or validated JSONB metadata columns rather than proliferating nullable vendor-specific columns.
