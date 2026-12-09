# Migrations, Seeders & Provider-Neutral Schemas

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

## Idempotent Seeders

Generate seeders with `pnpm exec nb database seeder create InitialData` (`src/database/seeders/`) and execute via `pnpm exec nb database seeder run`:

- Key reference data by stable business slugs/codes using `upsert` / `upsertMany` rather than assuming empty tables or hardcoded auto-increment IDs.
- Keep development fixtures separate from production bootstrap seeders.

## Provider-Neutral Persistence Modeling

When persisting resources backed by third-party providers (OAuth, payment gateways, LLM models, storage backends):

- Store a provider discriminator (`provider: string`) alongside the external identifier (`externalId: string`) with `@Unique({ properties: ["provider", "externalId"] })`, rather than baking a single vendor's column names into core domain tables.
- Separate catalog definitions (available plans/models) from tenant bindings/instances, and put vendor-specific raw payloads in typed or validated JSONB metadata columns rather than proliferating nullable vendor-specific columns.
