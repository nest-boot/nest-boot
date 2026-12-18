---
"@nest-boot/graphql": minor
"@nest-boot/auth": minor
"@nest-boot/custom-field": minor
"@nest-boot/custom-view": minor
---

Isolate dynamic GraphQL enums per Nest application. Auth, Custom Field and Custom View can now use different catalogs in the same process.

Declare a stable enum reference and contribute each feature’s `values` through `GraphQLModule.forFeature({ enums })`. The schema builder combines these members per application, including in Nest preview. Separate feature registrations retain their type and value identities even when Nest uses `deep-hash` module IDs. An omitted or undefined internal value defaults to the member name before duplicate checks. Each member must map to a distinct internal value. Use `string` for role and permission properties and check membership against the application’s catalog. Conflicting definitions for the same reference fail schema generation.
