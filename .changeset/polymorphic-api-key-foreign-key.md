---
"@nest-boot/auth": minor
---

Enforce PostgreSQL foreign-key constraints with `ON DELETE CASCADE` on `ApiKey.owner` via feature-gated `GENERATED ALWAYS AS (...) STORED` columns, add Exclusive Arc nullable audit actor foreign keys (`createdBy*`, `lastModifiedBy*`, `revokedBy*` with `ON DELETE SET NULL`) and `lastModifiedAt` alongside permission-checked GraphQL `createdBy`, `lastModifiedBy`, and `revokedBy` relations and connection filter/sort aliases (`created_by_id`, `last_modified_by_id`, `revoked_by_id`, `last_modified_at`), remove the raw `createdById` GraphQL scalar and single-key `delete*ApiKey` mutations/service methods, and make revoked API keys (`revokedAt !== null`) a strictly read-only terminal state.
