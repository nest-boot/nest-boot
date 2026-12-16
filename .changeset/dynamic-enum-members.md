---
"@nest-boot/graphql": minor
"@nest-boot/custom-field": patch
"@nest-boot/custom-view": patch
---

Add `createDynamicEnumType()` to register a GraphQL string enum once and replace its members and descriptions before each schema build. Custom fields and saved views now reflect the current feature registrations, including removed resources. Saved view input validation uses the current members for each scope.
