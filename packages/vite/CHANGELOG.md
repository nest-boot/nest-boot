# @nest-boot/vite

## 8.1.1

### Patch Changes

- a3e2638: Enable the recommended `nest-boot/enum-member-naming` rule and align TypeScript enum values with their uppercase member names. GraphQL schema names, Nest parameter positions and BullMQ state tokens stay unchanged.
  
  Breaking change for `WorkspaceInvitationStatus`, `CustomFieldType` and `FileStatus` consumers. Update raw filters and payloads and migrate stored values, defaults, check constraints, partial indexes and row-level security policies to uppercase before deploying. Review generated migrations for missing case-only changes.

## 8.1.0

### Minor Changes

- 66f9323: Run Nest APIs with Vite using `nestBoot()` from `@nest-boot/vite`. The plugin reloads Nest during development and builds the production server and optional CLI.
  
  Full-stack apps must move the `nestBoot` import to `@nest-boot/vite` and use `plugins: [nestBoot(), tanstackStart(), react()]`. Import `tanstackStart` from `@nest-boot/tanstack-start` and move all options except the Nest `entry` to that plugin. Existing full-stack output paths stay the same.
