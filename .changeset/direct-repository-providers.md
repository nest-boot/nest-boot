---
"@nest-boot/database": major
"@nest-boot/eslint": major
---

Register `@Repository(Entity)` classes directly in Nest module `providers` and optionally export them by class. Import `DatabaseModule` to supply the entity manager. Nest Boot discovers the entities and shares MikroORM's cached repository instances.

Remove the `repositories` option from `forFeature` and `forFeatureAsync` and retire the ESLint rules that prohibited direct registration and repository exports.

Extend `database-repository-definition` to flag explicit constructors, Nest property injection, and static members that conflict with repository provider registration.
