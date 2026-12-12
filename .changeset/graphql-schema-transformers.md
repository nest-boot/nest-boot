---
"@nest-boot/graphql": minor
---

Register singleton `GraphQLSchemaTransformer` providers to extend a schema from feature modules. The framework awaits each transform in Nest discovery order before invoking the application’s `transformSchema`. Fields can prepare arguments before their final resolver.

GraphQL now always enables `sortSchema` and `transformAutoSchemaFile`. Remove both keys from module options. Code-first applications writing an SDL file run their transforms once for the file and once for the executable schema, before sorting each.
