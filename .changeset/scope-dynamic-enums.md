---
"@nest-boot/graphql": minor
"@nest-boot/auth": minor
"@nest-boot/custom-field": minor
"@nest-boot/custom-view": minor
---

Isolate dynamic GraphQL enums per Nest application. Auth, Custom Field and Custom View can now use different catalogs in the same process.

Declare a stable enum reference and supply the complete `values` map through `GraphQLModule.forFeature({ enums })` or `forFeatureAsync()`. Use `string` for role and permission properties and check membership against the application’s catalog. Conflicting definitions for the same reference fail schema generation.
