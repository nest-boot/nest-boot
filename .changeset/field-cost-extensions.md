---
"@nest-boot/graphql": minor
"@nest-boot/graphql-connection": minor
"@nest-boot/graphql-rate-limit": minor
---

Upgrade these three packages together. Move static class costs and class-level `@Extensions({ complexity })` to `@ObjectType({ complexity })`. Fields returning a single object inherit its default unless they declare their own cost, including zero. Lists need explicit pricing. Connection and Count keep their automatic estimates and settlement behavior.

Replace field-level `@Extensions({ complexity })`, the standalone `@Complexity` decorator and the complexity directive with the field’s `complexity` option. Use a number for fixed costs or an estimator for argument-based pricing. Include child costs during estimation and charge only the current field during settlement.

Remove `mutationComplexity` from `@Mutation()` options. Each root mutation field now costs a fixed 10 points plus its result cost, even with `complexity: 0`. The rate limiter rejects negative fixed costs even when child fields would offset them.
