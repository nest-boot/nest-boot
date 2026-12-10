---
name: nest-boot-domain-renaming
description: Execute complete, data-safe cross-layer domain, entity, module, or enum renames in Nest Boot v8 and NestJS applications. Use when renaming a domain concept across src/app domain role directories, TypeScript symbols, EntityRepository classes, MikroORM tables/columns/constraints/RLS policies, data-preserving nb database migrations, GraphQL schema/connections/enums, BullMQ queue wire contracts, client GraphQL codegen, i18n locale keys, and tests. For general module layout without renaming, use nest-boot-module-design.
---

# Nest Boot v8 Cross-Layer Domain Renaming

Treat domain renaming as a coordinated contract and persistence evolution—never a blind global find-and-replace. Keep source code, database schema, RLS policies, GraphQL contracts, background queues, client codegen, and documentation consistent while protecting existing production rows and external wire protocols.

## Workflow

1. **Define the semantic boundary (`old -> new` vs protected homonyms).**
   Write down the exact domain mapping and list identically spelled terms that must **not** change: external vendor webhook payloads, OAuth/HTTP header standards, URL routes promised to external integrators, historical audit strings, or generic programming identifiers.

2. **Build a full impact inventory before editing.**
   Search case-insensitively and across naming styles (`PascalCase`, `camelCase`, `kebab-case`, `snake_case`, `UPPER_SNAKE_CASE`) across:
   - `src/app/<domain>/` folders and role files (`entities/`, `repositories/`, `services/`, `resolvers/`, `controllers/`, `dtos/`, `connections/`, `enums/`, `queues/`, `processors/`, `schedulers/`, `commands/`, `agents/`, `tools/`, `utils/`)
   - Cross-domain `@/app/<domain>/.../<file>.js` imports and `src/app/app.module.ts`
   - MikroORM `@Entity`, `@Property`, `@Unique`, `@Index`, `@Check`, `@Entity({ policies })`, `UserFileModule.forFeature([Owner])` / `WorkspaceFileModule.forFeature([Owner])`, and `CustomFieldModule.forFeature([Owner])`
   - `ConnectionBuilder` `snake_case` filter/sort fields and `${EntityName}OrderField` enums
   - Client GraphQL operations, routes, components, and i18n locale namespaces/keys (`public/locales/*/*.json`)
   - Colocated unit `*.spec.ts`, `test/integration/*.spec.ts`, `test/e2e/*.spec.ts`, and Playwright `e2e/*.spec.ts`.

3. **Move and rename authoritative source definitions first (`git mv`).**
   - Use `git mv` on directories and files to preserve Git blame history, updating filenames to match `@nest-boot/eslint/app` role conventions (`<stem>.entity.ts`, `<stem>.repository.ts`, `<stem>.service.ts`, etc.).
   - Update class names, constructor DI parameter names (`nest-boot/dependency-injection-parameter-name`), `@Repository(NewEntity)`, `DatabaseModule.forFeature({ repositories: [NewEntityRepository] })`, and `registerEnumType(NewEnum, { name: "NewEnum" })`.

4. **Author data-preserving database migrations (never `DROP` + `ADD` live tables/columns).**
   - Run `pnpm exec nb database migration create` and **inspect every generated SQL statement**.
   - MikroORM's schema diff may emit `DROP TABLE` / `DROP COLUMN` + `CREATE` when an entity or property is renamed without explicit `tableName` / `fieldName`. Rewrite the migration SQL to use `ALTER TABLE ... RENAME TO ...`, `ALTER TABLE ... RENAME COLUMN ... TO ...`, constraint/index renames, and updated RLS `DROP POLICY` + `CREATE POLICY` statements, then verify `pnpm exec nb database migration check` returns `Schema is up-to-date.`.
   - Caution with polymorphic owner discriminators (`UserFileModule.forFeature` / `WorkspaceFileModule.forFeature` `owner_type` and `CustomFieldModule.forFeature` `CustomFieldDefinition` `owner_type`): update stored discriminator rows in the same migration transaction!

5. **Protect live Redis queues and external wire contracts.**
   If in-flight BullMQ jobs or external API consumers still use the old queue/job name or wire field during rolling deploys, either drain the queue first, keep an explicit wire name (`@Queue("legacy-wire-name")`), or map legacy keys at the transport boundary during a deprecation window.

6. **Regenerate derived artifacts and audit zero stale residue.**
   - Rebuild server & emit `schema.gql`, then run client `codegen` (`gql.ts`, `graphql.ts`)—never hand-edit generated client files.
   - Re-run `git grep -i "<old_term>"` across the repository to verify every remaining match is intentional (for example, historical migration files under `src/database/migrations/`—never rewrite already-released historical migrations!).
   - Run `format:check`, `lint`, `tsc --noEmit`, unit/integration/E2E tests, and `nb database migration check`.

## References

- [Cross-Layer Impact Matrix & Data-Safe Migration Patterns](references/renaming-workflow.md) — Layer-by-layer checklist, PostgreSQL rename + RLS policy SQL patterns, polymorphic owner backfills, and verification steps.
