---
"@nest-boot/custom-view": minor
"@nest-boot/graphql": minor
"@nest-boot/graphql-rate-limit": patch
"@nest-boot/auth": minor
"@nest-boot/graphql-connection": minor
"@nest-boot/file": patch
---

Add user and workspace saved views for opt-in GraphQL connections. Apply saved definitions with `customViewId` on matching root and nested list and count fields, intersect request criteria with saved criteria, and allow per-request sort overrides. Expose ownership metadata on scoped resources and preserve the public authorization subject on file connections. Recalculate the cost of prepared arguments before the business resolver runs, without modifying the source schema or execution info. Batch concurrent saved-view reads within the same database session and visibility scope.
