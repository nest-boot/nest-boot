---
"@nest-boot/graphql": minor
"@nest-boot/eslint": minor
"@nest-boot/auth": minor
"@nest-boot/custom-field": patch
"@nest-boot/custom-view": patch
"@nest-boot/file": patch
"@nest-boot/graphql-connection": minor
"@nest-boot/job-history": patch
---

Document static enums with `describeEnumType` in the enum file and pass the enum directly to `GraphQLModule.forFeature({ enums: [IssueState] })`. The recommended ESLint rule `nest-boot/graphql-require-describe-enum-type` checks this pattern in TypeScript source.

Static configuration objects are no longer accepted. Replace the removed Auth and GraphQL Connection configuration exports with `WorkspaceInvitationStatus`, `WorkspaceMemberStatus`, `WorkspaceMemberType`, `CountPrecision` and `OrderDirection`.

Create dynamic enums with `createDynamicEnumType({ name, description, directives })` and share the result across fields and features. Pass only `{ type, values }` to `forFeature`. Plain object references and per-feature enum metadata are no longer accepted. Replace Auth configuration exports such as `userRoleEnum` with the corresponding reference, such as `UserRole`.
