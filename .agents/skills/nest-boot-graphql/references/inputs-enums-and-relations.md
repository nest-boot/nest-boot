# Inputs, Enums, `Ref<T>` Field Resolution & Schema Verification

## 1. Enum Registration (`enums/*.enum.ts`)

Use `UPPER_SNAKE_CASE` for each TypeScript enum member and assign the identical string literal, for example `IN_PROGRESS = "IN_PROGRESS"`. The recommended `nest-boot/enum-member-naming` rule rejects implicit, numeric, computed and mismatched values. This rule applies to TypeScript enum declarations. Dynamic registrations can still map schema names to domain values.

Declare and describe the enum in `enums/issue-status-type.enum.ts` so Vite reloads them together. Register it with `GraphQLModule.forFeature({ enums: [IssueStatusType] })` in the owning module.

```ts
import { describeEnumType } from "@nest-boot/graphql";

export enum IssueStatusType {
  STARTED = "STARTED",
  COMPLETED = "COMPLETED",
}

describeEnumType(IssueStatusType, {
  name: "IssueStatusType",
  description: "Lifecycle category of an issue status.",
  valuesMap: {
    STARTED: { description: "Actively in progress." },
    COMPLETED: { description: "Finished successfully." },
  },
});
```

For a dynamic enum, export one reference from `enums/owner-type.enum.ts` and reuse it in `@Field(() => OwnerType)` and each feature module.

```ts
import { createDynamicEnumType } from "@nest-boot/graphql";

export const OwnerType = createDynamicEnumType({
  name: "OwnerType",
  description: "Resources that can own a record.",
});
```

Each enabled feature contributes members with distinct internal values. Member descriptions are optional.

```ts
import { GraphQLModule } from "@nest-boot/graphql";
import { Module } from "@nestjs/common";

import { OwnerType } from "./enums/owner-type.enum.js";

@Module({
  imports: [
    GraphQLModule.forFeature({
      enums: [{ type: OwnerType, values: { ISSUE: { value: "Issue" } } }],
    }),
  ],
})
export class IssueModule {}
```

## 2. Validated Inputs (`dtos/*.input.ts`)

Pair `@InputType()` / `@Field(() => ...)` from `@nest-boot/graphql` with `@ZodField` / `ZodPartialType` from `@nest-boot/validator`:

```ts
import { Field, ID, InputType, Int, PartialType } from "@nest-boot/graphql";
import { ZodField, ZodPartialType } from "@nest-boot/validator";

@InputType({ description: "Input payload for creating an issue." })
export class IssueCreateInput {
  @Field(() => String, { description: "Short summary of the issue." })
  @ZodField((z) => z.string().trim().min(1).max(240))
  title!: string;

  @Field(() => ID, { description: "Issue status ID assigned to the issue." })
  @ZodField((z) => z.uuid())
  statusId!: string;

  @Field(() => ID, {
    nullable: true,
    description: "Optional parent issue ID for sub-issues.",
  })
  @ZodField((z) => z.uuid().nullish())
  parentId?: string | null;

  @Field(() => Int, {
    nullable: true,
    description: "Optional effort estimate between 1 and 100.",
  })
  @ZodField((z) => z.int().min(1).max(100).nullish())
  estimate?: number | null;
}

@InputType({ description: "Input payload for updating an issue." })
export class IssueUpdateInput extends ZodPartialType(
  IssueCreateInput,
  PartialType,
) {}
```

- Distinguish patch semantics on updates: `undefined` (field omitted) preserves existing value; `null` clears a nullable column (`.nullish()` permits both, whereas `.optional()` rejects explicit `null`).

## 3. Resolving MikroORM `Ref<T>` & 1:N Relations Without N+1

Entities declare to-one associations as `Ref<Target>` (`ref: true`) without exposing raw `Ref` wrappers directly as `@Field` on the entity class. Expose the GraphQL field in `@Resolver(() => Entity)`:

Use `ref.id` for the foreign key. Load the target on demand with `load({ dataloader: true })` or `loadOrFail({ dataloader: true })` for a required relation. Concurrent field resolutions batch into one `$in` query.

```ts
import { PreAuthorize } from "@nest-boot/auth";
import { Parent, ResolveField, Resolver } from "@nest-boot/graphql";

import { Issue } from "../entities/issue.entity.js";

@Resolver(() => Issue)
export class IssueResolver {
  @PreAuthorize("read", Issue)
  @ResolveField(() => Issue, {
    nullable: true,
    description: "Parent issue when this issue is a sub-issue.",
  })
  async parent(@Parent() issue: Issue): Promise<Issue | null> {
    if (!issue.parent) {
      return null;
    }
    const parent = await issue.parent.load({ dataloader: true });
    return parent && !parent.trashedAt ? parent : null;
  }
}
```

- When a field belongs to Domain A's GraphQL type (`Project.issues`) but delegates to Domain B's query service (`IssueService.listProjectIssues`), place the field resolver (`ProjectIssuesResolver` with `@Resolver(() => Project)`) inside Domain B (`issue/resolvers/project-issues.resolver.ts`) so dependency direction remains one-way (`IssueModule -> ProjectModule`).
- Library modules can apply configurable class decorators synchronously to a base resolver with `createDynamicResolver(BaseResolver, decorators)` from `@nest-boot/graphql` inside `ConfigurableModuleBuilder.setExtras(...)`.

## 4. Schema & Client Verification Checklist

1. Start or build the server / run tests that emit `schema.gql`, and inspect the diff in `schema.gql` for unintended nullable shifts, duplicate type names, or unexposed `Ref<T>` fields.
2. Regenerate typed client artifacts (`pnpm --filter <client> codegen`) whenever `schema.gql` or client GraphQL documents change—never hand-edit generated `gql.ts` / `graphql.ts` files.
3. Verify list queries pass explicit `first` (for example `first: 30`), omit nested 1:N connections on list views to stay well below `maxCost: 1000`, and pass programmatic constraints via `filter` rather than string-concatenated `query`.
