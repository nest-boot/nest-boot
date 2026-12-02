---
"@nest-boot/database": minor
"@nest-boot/auth": minor
"@nest-boot/custom-field": patch
"@nest-boot/eslint": patch
---

Replace standalone RLS policy factories with composable `BaseEntity` mixins and add composite tenant `ManyToOne` decorators:

- `@nest-boot/database`: add `mixinSoftDelete` (`WithSoftDelete`), `mixinTenant`, and `@TenantManyToOne`; expose GraphQL `@ObjectType({ isAbstract: true })` and `@Field()` (`id`, `createdAt`, `updatedAt`) on `BaseEntity`; require `BaseEntity` on entity mixins and rename `Positioned` to `WithPosition`; bump `@mikro-orm/*` to `7.2.13`.
- `@nest-boot/auth`: add `mixinUser` (`WithUser`), `mixinWorkspace` (`WithWorkspace`), `mixinWorkspaceMember` (`WithWorkspaceMember`), `@UserManyToOne`, `@WorkspaceManyToOne`, and `@WorkspaceMemberManyToOne`.
- `@nest-boot/custom-field`: require `BaseEntity` in `mixinCustomFields`, mark generated abstract classes with `@ObjectType({ isAbstract: true })`, and adopt `mixinWorkspace`.
- `@nest-boot/eslint`: recognize `TenantManyToOne`, `UserManyToOne`, `WorkspaceManyToOne`, and `WorkspaceMemberManyToOne` as relation decorators in entity and GraphQL field rules.
