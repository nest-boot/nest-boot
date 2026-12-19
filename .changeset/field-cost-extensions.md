---
"@nest-boot/graphql": minor
"@nest-boot/graphql-connection": minor
"@nest-boot/graphql-rate-limit": minor
---

Upgrade these three packages together. Move static class costs to `@ObjectType({ complexity })` or `@Complexity(cost)`. Fields returning a single object inherit its default unless they declare their own cost, including zero. Lists need explicit pricing. Connection and Count keep their automatic estimates and settlement behavior.

Import `@Complexity` from `@nest-boot/graphql`. Replace the former complexity directive and multiplier options with a number or an estimator that reads the effective arguments. Include child costs during estimation and charge only the current field during settlement.
