---
"@nest-boot/graphql": minor
"@nest-boot/auth": minor
"@nest-boot/custom-field": minor
"@nest-boot/custom-view": minor
---

Isolate dynamic GraphQL enums per Nest application. Auth, Custom Field and Custom View can now use different catalogs in the same process.

`createDynamicEnumType()` now returns a GraphQL type reference. Replace the tuple setter with `DynamicEnumRegistry.register(type, values)` using a native `GraphQLEnumValueConfigMap`. Import `DynamicEnumModule` to inject the registry. Use `string` for role and permission properties and check membership against the application's domain catalog. When building a raw Nest schema directly, apply `registry.transform(schema)` before consuming it.
