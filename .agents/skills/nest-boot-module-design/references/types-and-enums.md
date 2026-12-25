# DTOs, Types, Interfaces & Enums

## Classes vs Compile-Time Types

Use classes for GraphQL and [Zod DTOs](../../nest-boot-validator/SKILL.md) because decorators need runtime metadata. Use types or interfaces for compile-time contracts.

## Enums

Use `UPPER_SNAKE_CASE` for each TypeScript enum member and assign the identical string literal, for example `IN_PROGRESS = "IN_PROGRESS"`. The recommended `nest-boot/enum-member-naming` rule rejects implicit, numeric, computed and mismatched values.

Map external tokens and numeric codes at the integration boundary. When values are persisted, verify data, defaults, checks, partial indexes and RLS policies in both migration directions. Keep protocol exceptions local to the declaration and explain the reason, as in BullMQ’s `JobStatus`.

Keep a single source of truth per finite domain set and layer persistence/API metadata onto that one enum:

```ts
import { describeEnumType } from "@nest-boot/graphql";

export enum IssueRelationType {
  BLOCKS = "BLOCKS",
  DUPLICATE = "DUPLICATE",
  RELATED = "RELATED",
}

describeEnumType(IssueRelationType, {
  name: "IssueRelationType",
  description: "Directional or symmetric relationship between two issues.",
  valuesMap: {
    BLOCKS: { description: "Source issue blocks the target issue." },
    DUPLICATE: { description: "Source issue duplicates the target issue." },
    RELATED: { description: "Issues are related without blocking." },
  },
});
```

- Import `GraphQLModule.forFeature({ enums: [IssueRelationType] })` in the owning module.
- Reference the same enum in MikroORM `@Enum(() => IssueRelationType)` on entities and `@ZodField((z) => z.enum(IssueRelationType))` on DTOs.
