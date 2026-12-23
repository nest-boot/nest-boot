---
name: nest-boot-custom-field
description: Add workspace-scoped dynamic custom fields, role-restricted field definitions, and transactional JSONB value validation to domain entities with @nest-boot/custom-field in Nest Boot v8. Use when registering owners per domain via CustomFieldModule.forFeature([Owner]), composing mixinCustomFields / HasCustomFields and mixinCustomFieldsInput, enforcing readRoles/writeRoles subset and required-field rules, calling CustomFieldService.applyValueChanges inside transactions, or querying customField / customFields jsonValue in GraphQL.
---

# Nest Boot custom fields

## Register an owner

Register each owner once in its domain with `CustomFieldModule.forFeature([Issue])`. The feature contributes to `CustomFieldOwnerType` and exposes `CustomFieldService`. Service-only consumers import the static module. Include at least one owner when building the schema.

Compose `mixinCustomFields(mixinWorkspace(BaseEntity))` and `mixinCustomFieldsInput()`. Keep the raw JSONB column private so reads pass through the shared resolver. If a plain superclass interrupts GraphQL inheritance, declare `implements: () => [HasCustomFields]` explicitly.

## Check permissions

- Reading definitions requires `read` on the owner class. Writing definitions requires `getAuthAbility().authorizeUnrestricted("manage", OwnerClass)`.
- A role list of `null` grants every workspace role, including service accounts. An empty list grants none. Preserve that distinction when a configured role disappears.
- Writers must be able to read the field. Required definitions need both role lists set to `null` so every creator can supply a value.

## Write and read values

Authorize the owner instance in the service. Inside the owner's `em.transactional` callback call `customFieldService.applyValueChanges(owner, changes)`. On creation pass `input.customFields ?? []` even when omitted so required fields are checked. On update, omitted keys preserve values and `value: null` clears an optional field.

For text and text lists, choose either predefined options or a regular expression. Send values as GraphQL strings. Encode lists, money and JSON as JSON text. Read typed values through `customField(key)` or `customFields(keys)` and `jsonValue`. A hidden field can resolve to `null`.

Deleting a definition frees its key immediately. Query active definitions with `deletedAt: null`. Values are stored by definition ID. Run `nb queue start --queue schedule` to remove old values before final deletion.

## References

- [Entity/DTO Wiring, 16 Field Types, Limits & Transaction Flow](references/definitions-values-and-limits.md)
