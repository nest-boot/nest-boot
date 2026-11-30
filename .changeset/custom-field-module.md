---
"@nest-boot/custom-field": minor
---

Add workspace-scoped custom field definitions and typed values to MikroORM entities with `mixinCustomFields`. Expose definition management, field lookup, and atomic updates through GraphQL.

Import `CustomFieldModule` once in the root module. Register owner classes with `CustomFieldModule.forFeature([Issue])`. Their names generate the GraphQL `CustomFieldOwnerType` enum for field definitions. Definition mutations require the current request's Auth ability to manage the registered owner class. Use `mixinCustomFieldsInput()` on resource inputs and call `CustomFieldService.apply()` in the resource's create or update transaction.

With `ScheduleModule` configured and its worker running, deleted definitions’ stored values are purged hourly. Applications with another scheduler can call `CustomFieldService.purgeDeletedFields()` directly.
