---
"@nest-boot/custom-view": minor
"@nest-boot/graphql-connection": minor
---

Add user and workspace saved views for opt-in GraphQL connections. Apply saved definitions with `customViewId` on matching root and nested list and count fields, intersect request criteria with saved criteria, and allow per-request sort overrides. Infer user or workspace scope from the owner declared by the resource’s tenant mixin. Use `intersectConnectionFilters` to combine additional public criteria with a coerced connection filter and validate the combined predicate against the field’s active scalar. Batch concurrent saved-view reads within the same database session and visibility scope.
