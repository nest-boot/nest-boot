---
"@nest-boot/custom-view": minor
"@nest-boot/graphql": minor
"@nest-boot/graphql-rate-limit": patch
"@nest-boot/graphql-connection": minor
---

Add user and workspace saved views for opt-in GraphQL connections. Apply saved definitions with `customViewId` on matching root and nested list and count fields, intersect request criteria with saved criteria, and allow per-request sort overrides. Infer user or workspace scope from the owner declared by the resource’s tenant mixin. Recalculate the cost of prepared arguments before the business resolver runs, without modifying the source schema or execution info. Batch concurrent saved-view reads within the same database session and visibility scope.

GraphQL now always enables `sortSchema` and `transformAutoSchemaFile`. Remove these keys from module options. Code-first applications writing an SDL file now run their `transformSchema` callback once for the file and once for the executable schema, both before sorting.

Feature modules can register singleton `GraphQLSchemaTransformer` providers. Their `transform(schema)` methods run before the application transform. Use `withFieldArgsTransform` to prepare a field’s arguments before its final resolver.
