---
"@nest-boot/custom-field": minor
---

Add workspace-scoped custom field definitions and typed values to MikroORM entities with `mixinCustomFields`. Expose definition management, field lookup, and atomic updates through GraphQL. Submit values with `CustomFieldValueInput.value: String` and read typed values with `CustomField.jsonValue: JSON`.

Import `CustomFieldModule` once in the root module. Register owner classes with `CustomFieldModule.forFeature([Issue])`. Their names generate the GraphQL `CustomFieldOwnerType` enum for field definitions. Definition mutations require unrestricted management of the owner type. Reading field values requires read access to the owner instance and a role allowed by the definition. Use `mixinCustomFieldsInput()` on resource inputs and call `CustomFieldService.applyValueChanges()` in the resource's create or update transaction. When updating an existing owner, acquire a pessimistic write lock when loading it and hold the lock through the flush so concurrent patches preserve each other’s values.

With `ScheduleModule` configured and its worker running, the hourly cleanup removes stored values by deleted definition ID, then removes the definition. The same field key can be reused immediately.
