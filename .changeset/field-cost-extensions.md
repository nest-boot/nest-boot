---
"@nest-boot/custom-field": patch
"@nest-boot/graphql": minor
"@nest-boot/graphql-connection": minor
"@nest-boot/graphql-rate-limit": minor
---

Upgrade these packages together. Move static class costs and class-level `@Extensions({ complexity })` to `@ObjectType({ complexity })`. Fields returning a single object inherit its default unless they declare their own cost, including zero. Lists need explicit pricing. Connections charge for page rows even when edges are omitted. Only edges multiply child estimates by page size. Count includes selected child costs.

Replace field-level `@Extensions({ complexity })`, the standalone `@Complexity` decorator and the complexity directive with the field’s `complexity` option. Use a number for fixed costs or an estimator for argument-based pricing. Functions return the full subtree cost in both phases. Replace `resolved.result` callbacks with `{ estimate, actual }` and read `result` directly in `actual`. Both callbacks receive `parentArgs` and `childComplexity`. During settlement the latter already includes every executed list item. Replace `ComplexityEstimator` with `CostEstimator` or `ActualCostEstimator<Result>`. Use `CostEstimatorArgs` and `ActualCostEstimatorArgs<Result>` in place of `ComplexityEstimatorArgs` and `FieldComplexityEstimatorArgs<Result>`.

Remove `mutationComplexity` from `@Mutation()` options. Each root mutation field now costs a fixed 10 points plus its result cost, even with `complexity: 0`. The rate limiter rejects negative fixed costs even when child fields would offset them.
