---
"@nest-boot/graphql": minor
"@nest-boot/graphql-connection": minor
"@nest-boot/graphql-rate-limit": minor
---

Upgrade these three packages together. Move static class costs to `@ObjectType({ complexity })`. Fields returning a single object inherit its default unless they declare their own cost, including zero. Lists need explicit pricing. Connection and Count keep their automatic estimates and settlement behavior.

Replace the removed `@Complexity` decorator and directive with the field’s `complexity` option. Use a number for fixed costs or an estimator for argument-based pricing. Include child costs during estimation and charge only the current field during settlement.
