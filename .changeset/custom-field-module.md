---
"@nest-boot/custom-field": minor
---

Add workspace-scoped custom field definitions and typed values to MikroORM entities with `mixinCustomFields`. Expose definition management, field lookup, and atomic updates through GraphQL.

Import `CustomFieldModule` or call `CustomFieldModule.forRoot()` once. Each participating domain module registers its entities and update hooks with `CustomFieldModule.forFeature()`.
