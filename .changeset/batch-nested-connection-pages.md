---
"@nest-boot/graphql-connection": minor
"@nest-boot/auth": patch
"@nest-boot/custom-field": patch
"@nest-boot/custom-view": patch
"@nest-boot/file": patch
"@nest-boot/job-history": patch
"@nest-boot/eslint": patch
---

Replace injected `ConnectionManager` queries with static `find`, `count`, `findByParent` and `countByParent` methods on generated connections. Page and count queries share the active transaction or request manager. Batch by the combined predicate and reuse parsed searches within a batch. Compatible aliases share the largest requested page per parent. QueryBuilder subqueries run separately. Connections use `PopulateHint.ALL` regardless of the ORM default. Replace `populateWhere` and `$infer` with explicit paths or scoped relation queries. Nested pages and counts accept a node's many-to-one field or a parent's one-to-many or many-to-many collection. Compatible queries use lateral joins with independent limits per parent. Move calls into domain services.

Import `GraphQLConnectionModule` directly in feature modules to register shared enums. Remove calls to `GraphQLConnectionModule.forRoot()` and `GraphQLConnectionModule.forRootAsync()`.
