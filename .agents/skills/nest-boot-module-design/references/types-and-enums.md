# DTOs, Types, Interfaces & Enums

## Classes vs Compile-Time Types

TypeScript `interface` and `type` declarations erase at compile time. Choose the construct based on whether runtime metadata is needed:

- **Use `class` (`dtos/*.{input,args,connection,object,dto}.ts`)** whenever GraphQL (`@InputType`, `@ArgsType`, `@ObjectType`) or runtime validation (`@ZodObject`, `@ZodField` from `@nest-boot/validator`) needs decorator metadata.
- **Never use `class-validator` or `class-transformer` in Nest Boot v8.** Runtime input validation is handled uniformly by Zod v4 and `@nest-boot/validator` (`ValidatorModule` global `APP_PIPE`). See `nest-boot-validator`.
- **Use `interface` or `type`** for internal service/repository parameters, pure utility contracts, and compile-time type helpers. Short, single-file helper types stay inside their consuming file; cross-file contracts go in `interfaces/*.interface.ts` or `types/*.type.ts`.

## Enums (`enums/*.enum.ts`)

In `@nest-boot/eslint/app` and `@nest-boot/eslint/library`, every TypeScript `enum` declaration must reside in `enums/<kebab-name>.enum.ts` (`misplacedEnum` blocks `TSEnumDeclaration` everywhere else).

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
- Do not duplicate parallel string unions and enums for the same domain concept.
