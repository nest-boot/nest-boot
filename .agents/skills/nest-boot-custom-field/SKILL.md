---
name: nest-boot-custom-field
description: Add workspace-scoped dynamic custom fields, role-restricted field definitions, and transactional JSONB value validation to domain entities with @nest-boot/custom-field in Nest Boot v8. Use when registering owners per domain via CustomFieldModule.forFeature([Owner]), composing mixinCustomFields / HasCustomFields and mixinCustomFieldsInput, enforcing readRoles/writeRoles subset and required-field rules, calling CustomFieldService.applyValueChanges inside transactions, or querying customField / customFields jsonValue in GraphQL.
---

# Nest Boot v8 Dynamic Custom Fields (`@nest-boot/custom-field`)

`@nest-boot/custom-field` provides workspace- and `ownerType`-scoped custom field definitions (`CustomFieldDefinition`), RE2-safe and Shopify-bounded value validation across 16 scalar/list types, role-based field visibility/mutability, GraphQL field resolvers, and background value cleanup.

## Core Principles

1. **Register owners per domain via `CustomFieldModule.forFeature([Owner])` (no root import needed).**
   - Import `CustomFieldModule.forFeature([Issue])` in the owning domain module. Register each owner once and at least one owner across the application to populate `CustomFieldOwnerType`. The feature re-exports `CustomFieldModule` for direct `CustomFieldService` injection.
   - `CustomFieldModule` hosts the root definition operations and a shared resolver for all GraphQL types implementing `HasCustomFields`. The core module shares `CustomFieldService`, `CustomFieldDefinition` registration, and `CustomFieldRetentionScheduler`.
   - Feature discovery registers `CustomFieldOwnerType` members in the application’s `DynamicEnumRegistry`. Use the generated SDL or executable schema. Apply the registry’s `transform()` to raw `GraphQLSchemaFactory.create()` results. Check role names against `WorkspaceMemberService.isRoleDefined()`.
   - In service-only modules that do not own custom fields but inject `CustomFieldService`, import bare `CustomFieldModule`.

2. **Compose `mixinCustomFields` (`HasCustomFields`) on the entity and `mixinCustomFieldsInput` on DTOs.**
   - `mixinCustomFields` supplies the `HasCustomFields` property contract and GraphQL interface. Leave the JSONB property undecorated by `@Field` so all GraphQL reads use the shared resolver's permission checks.
   - Keep GraphQL-decorated bases adjacent. Declare `implements: () => [HasCustomFields]` on the concrete `@ObjectType` if a plain superclass separates it from the mixin.
   - Entity: `@ObjectType() @Entity() export class Issue extends mixinCustomFields(mixinWorkspace(BaseEntity))` — adds a `GIN`-indexed `customFields` JSONB column (`defaultRaw: "'{}'::jsonb"`) keyed internally by `CustomFieldDefinition.id`.
   - Input DTOs: `export class CreateIssueInput extends mixinCustomFieldsInput()` (adds `customFields?: CustomFieldValueInput[] | null` validated by `changesSchema.nullish()`), and `UpdateIssueInput extends ZodPartialType(CreateIssueInput, PartialType)`.

3. **Grant unconditional `manage` ability for definition writes and respect `readRoles` / `writeRoles` invariants.**
   - Reading definitions (`customFieldDefinitions(ownerType: ISSUE, first: 50)`) requires `read` on the owner entity class.
   - Creating, updating, or deleting a `CustomFieldDefinition` requires **`getAuthAbility().authorizeUnrestricted("manage", OwnerClass)`**—a field- or condition-restricted grant is rejected.
   - `readRoles` and `writeRoles` (`WorkspaceRole[] | null`):
     - `null` grants access to all workspace roles, including service accounts; `[]` grants **no** roles (and removing the last active role from config fails closed to `[]`, never escalating to `null`).
     - **Subset invariant**: When both are set, `writeRoles` must be a subset of `readRoles` (`BadRequestException` otherwise).
     - **Required-field invariant**: Definitions with `validations.required: true` **must** keep `readRoles: null` and `writeRoles: null` so service accounts and all writers can initialize required fields on creation.
     - **`options` vs `regex` mutual exclusivity**: On `TEXT` / `TEXT_LIST` / `TEXTAREA`, `validations.options` (dropdown choices, `TEXT` / `TEXT_LIST` only) and `validations.regex` (`TEXT` / `TEXTAREA` only, evaluated with linear-time `re2js`) cannot both be set.

4. **Always call `customFieldService.applyValueChanges` inside `em.transactional(...)`.**
   - The examples use the `@nest-boot/custom-field` 8.2.0 signature. When upgrading from 8.1.x, authorize the create or update on the owner instance in the domain service, then call `applyValueChanges(owner, changes)` inside the transaction callback. Omit the former manager and action arguments.
   - `applyValueChanges(owner, customFields ?? [])` **throws** if called outside an active transaction.
   - On `"create"`, always invoke `applyValueChanges` even when `input.customFields` is omitted or empty so `validations.required` definitions are enforced!
   - On `"update"`, pass `customFields` when supplied (`value: null` clears an optional field; omitting keys preserves existing values; all required definitions on the owner remain enforced).

5. **Write values as GraphQL `String`, read typed values via `jsonValue`, and run `schedule` workers.**
   - Inputs pass `CustomFieldValueInput` (`{ key, value }` or `{ definitionId, value }`, strictly `key` XOR `definitionId`) with `value` encoded as a GraphQL `String` (plain strings for text/textarea/date/datetime/url, `"0"`/`"false"` for numbers/booleans, JSON strings for `*_LIST`, `MONEY`, and `JSON`).
   - GraphQL reads expose `customField(key: "...") { jsonValue }` and `customFields(keys: [...]) { key type jsonValue }` (max 128 keys; charges `max(1, keys.length * (1 + childComplexity))` complexity points; unreadable fields resolve to `null`).
   - Deleting a definition sets `deletedAt` (immediately hiding values and freeing `key` for reuse), while `CustomFieldRetentionScheduler` (`nb queue start --queue schedule`) strips deleted definition IDs from owner JSONB rows in bounded batches of 100 before hard-deleting the definition.

## References

- [Entity/DTO Wiring, 16 Field Types, Limits & Transaction Flow](references/definitions-values-and-limits.md) — Complete `Issue` + `IssueService` wiring, all 16 `CustomFieldType` formats and Shopify limits, and cleanup mechanics.
