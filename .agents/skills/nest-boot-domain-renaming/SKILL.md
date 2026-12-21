---
name: nest-boot-domain-renaming
description: Execute complete, data-safe cross-layer domain, entity, module, or enum renames in Nest Boot v8 and NestJS applications. Use when renaming a domain concept across src/app domain role directories, TypeScript symbols, EntityRepository classes, MikroORM tables/columns/constraints/RLS policies, data-preserving nb database migrations, GraphQL schema/connections/enums, BullMQ queue wire contracts, client GraphQL codegen, i18n locale keys, and tests. For general module layout without renaming, use nest-boot-module-design.
---

# Nest Boot domain renaming

## Workflow

1. Map the old and new concepts. Record protected names such as vendor headers, external URLs, audit history and unrelated homonyms. Search across identifier casing, separators and plural forms.
2. Move the owning source with `git mv`. Trace imports, module providers, GraphQL enum registrations, connections, filters and sort fields. Check clients, routes, tests and [dynamic translation keys](../nest-boot-i18n/SKILL.md).
3. Decide whether the stored name should change. Preserve it with `tableName` or `fieldName` when appropriate. Otherwise create a new migration with `nb database migration create`. Replace destructive drop/create pairs with SQL renames. Keep released migrations intact.
4. Backfill enum values and file or custom field `owner_type` discriminators in the same migration as their constraints. Check generated foreign keys, partial indexes, checks and RLS policies. Apply `nb database migration up` to a populated test database. Verify existing rows and scoped access, then run `nb database migration check`.
5. Plan the deployment window. Drain old jobs or retain their wire names until consumers migrate. Scheduler IDs derive from class and method names. Map legacy external fields at the boundary if needed.
6. Regenerate `schema.gql` and client codegen. Search for stale enum literals in agent tool schemas, translations and tests. Run the affected checks. Account for each remaining match, including historical migrations.

## References

- [Cross-Layer Impact Matrix & Data-Safe Migration Patterns](references/renaming-workflow.md)
