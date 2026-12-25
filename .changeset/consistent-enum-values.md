---
"@nest-boot/eslint": minor
"@nest-boot/graphql": patch
"@nest-boot/vite": patch
"@nest-boot/auth": major
"@nest-boot/custom-field": major
"@nest-boot/file": major
"@nest-boot/job-history": patch
---

Enable the recommended `nest-boot/enum-member-naming` rule and align TypeScript enum values with their uppercase member names. GraphQL schema names, Nest parameter positions and BullMQ state tokens stay unchanged.

Breaking change for `WorkspaceInvitationStatus`, `CustomFieldType` and `FileStatus` consumers. Update raw filters and payloads and migrate stored values, defaults, check constraints, partial indexes and row-level security policies to uppercase before deploying. Review generated migrations for missing case-only changes.
