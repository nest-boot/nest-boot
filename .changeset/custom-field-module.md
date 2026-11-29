---
"@nest-boot/custom-field": minor
---

Add workspace-scoped custom field definitions and typed values to MikroORM entities with `mixinCustomFields`. Expose definition management, field lookup, and atomic updates through GraphQL.

Import `CustomFieldModule` or call `CustomFieldModule.forRoot()` once. Register owner classes with `CustomFieldModule.forFeature([Issue])` or supply an entry such as `{ entity: Project, beforeUpdate }`. The registered class names generate the GraphQL `CustomFieldOwnerType` enum for `ownerType`; writes identify the resource by `ownerId`.
