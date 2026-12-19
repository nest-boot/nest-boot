---
"@nest-boot/graphql": minor
"@nest-boot/custom-view": patch
---

Use `getObjectTypeName(target)` to read the name declared by a class's own `@ObjectType()` decorator before building a schema. It returns `undefined` for undecorated subclasses.

`@nest-boot/graphql` no longer exports `TypeMetadataStorage`, `BaseExplorerService` or `ExploredResolverMetadata`. Upgrade Custom View alongside GraphQL so connection registration uses the new helper.
