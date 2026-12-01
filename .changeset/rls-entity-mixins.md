---
"@nest-boot/database": minor
"@nest-boot/auth": minor
"@nest-boot/custom-field": patch
---

Replace standalone RLS policy factories (`softDeletePolicies`, `workspaceScopePolicy`, `userScopePolicy`) with composable MikroORM entity mixins and unify mixin capability interfaces under `With*`:

- Add `mixinSoftDelete` (`WithSoftDelete`) and `mixinTenant` to `@nest-boot/database`, add `decorators` support to `mixinPosition`, and rename `Positioned` to `WithPosition`.
- Add `mixinUser` (`WithUser`), `mixinWorkspace` (`WithWorkspace`), and `mixinWorkspaceMember` (`WithWorkspaceMember`) to `@nest-boot/auth` with session-backed `defaultRaw` defaults and native PostgreSQL RLS policies.
- Adopt `mixinWorkspace` in `@nest-boot/custom-field` and `examples/server`.
