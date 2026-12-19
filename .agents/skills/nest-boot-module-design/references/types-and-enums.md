# DTOs, Types, Interfaces & Enums

## Classes vs Compile-Time Types

Use classes for GraphQL and [Zod DTOs](../../nest-boot-validator/SKILL.md) because decorators need runtime metadata. Use types or interfaces for compile-time contracts.

## Enums

Keep a single source of truth per finite domain set and layer persistence/API metadata onto that one enum:

```ts
import type { GraphQLEnumOptions } from "@nest-boot/graphql";

export enum IssueRelationType {
  BLOCKS = "BLOCKS",
  DUPLICATE = "DUPLICATE",
  RELATED = "RELATED",
}

export const issueRelationTypeEnum = {
  type: IssueRelationType,
  name: "IssueRelationType",
  description: "Directional or symmetric relationship between two issues.",
  valuesMap: {
    BLOCKS: { description: "Source issue blocks the target issue." },
    DUPLICATE: { description: "Source issue duplicates the target issue." },
    RELATED: { description: "Issues are related without blocking." },
  },
} satisfies GraphQLEnumOptions;
```

- Import `GraphQLModule.forFeature({ enums: [issueRelationTypeEnum] })` in the owning module.
- Reference the same enum in MikroORM `@Enum(() => IssueRelationType)` on entities and `@ZodField((z) => z.enum(IssueRelationType))` on DTOs.
