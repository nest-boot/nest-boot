# Inputs, Enums, `Ref<T>` Field Resolution & Schema Verification

## 1. Enum Registration (`enums/*.enum.ts`)

For a fixed enum, declare it in `enums/<kebab>.enum.ts` and export its definition with `satisfies GraphQLEnumOptions`. Import `GraphQLModule.forFeature({ enums: [issueStatusTypeEnum] })` in the owning module. Use `types` for additional schema roots. Register only the definitions of enabled features. Keep the GraphQL name identical to the TypeScript identifier. For application-specific members, declare `const OwnerType = Object.freeze<Record<string, string>>({})` at module scope and use `@Field(() => OwnerType)` on a `string` property. Each feature can supply its own `GraphQLEnumValueConfigMap` through `GraphQLModule.forFeature({ enums: [{ type: OwnerType, name: "OwnerType", description: "Resource owners.", values }] })`. The schema builder merges contributions for that reference within the application. Give each member a distinct internal value. Member descriptions are optional. Conflicting definitions for the same reference fail schema generation. Referenced enums need at least one member. Validate domain values against application services.

```ts
import type { GraphQLEnumOptions } from "@nest-boot/graphql";

export enum IssueStatusType {
  TRIAGE = "TRIAGE",
  BACKLOG = "BACKLOG",
  UNSTARTED = "UNSTARTED",
  STARTED = "STARTED",
  COMPLETED = "COMPLETED",
  CANCELED = "CANCELED",
  DUPLICATE = "DUPLICATE",
}

export const issueStatusTypeEnum = {
  type: IssueStatusType,
  name: "IssueStatusType",
  description: "Lifecycle category of an issue status.",
  valuesMap: {
    TRIAGE: { description: "Awaiting triage before entering backlog." },
    BACKLOG: { description: "Accepted into the backlog." },
    UNSTARTED: { description: "Scheduled for work but not yet started." },
    STARTED: { description: "Actively in progress." },
    COMPLETED: { description: "Finished successfully." },
    CANCELED: { description: "Closed without completion." },
    DUPLICATE: { description: "Closed as a duplicate of another issue." },
  },
} satisfies GraphQLEnumOptions;
```

## 2. Validated Inputs (`dtos/*.input.ts`)

Pair `@InputType()` / `@Field(() => ...)` from `@nest-boot/graphql` with `@ZodField` / `ZodPartialType` from `@nest-boot/validator`:

```ts
import { Field, ID, InputType, Int, PartialType } from "@nest-boot/graphql";
import { ZodField, ZodPartialType } from "@nest-boot/validator";

@InputType({ description: "Input payload for creating an issue." })
export class CreateIssueInput {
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
export class UpdateIssueInput extends ZodPartialType(
  CreateIssueInput,
  PartialType,
) {}
```

- Distinguish patch semantics on updates: `undefined` (field omitted) preserves existing value; `null` clears a nullable column (`.nullish()` permits both, whereas `.optional()` rejects explicit `null`).

## 3. Resolving MikroORM `Ref<T>` & 1:N Relations Without N+1

Entities declare to-one associations as `Ref<Target>` (`ref: true`) without exposing raw `Ref` wrappers directly as `@Field` on the entity class. Expose the GraphQL field in `@Resolver(() => Entity)`:

- If the parent query always populates the relation (`populate: ["status"]`), return `issue.status.getEntity()`.
- If the association is loaded on demand across list edges, call `load({ dataloader: true })` so concurrent field resolutions batch into one `$in` query:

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
    const parent = await issue.parent.load({
      dataloader: true,
      populate: ["status", "project"],
    });
    return parent && !parent.trashedAt ? parent : null;
  }
}
```

- When a field belongs to Domain A's GraphQL type (`Project.issues`) but delegates to Domain B's query service (`IssueService.listProjectIssues`), place the field resolver (`ProjectIssuesResolver` with `@Resolver(() => Project)`) inside Domain B (`issue/resolvers/project-issues.resolver.ts`) so dependency direction remains one-way (`IssueModule -> ProjectModule`).
- Library modules can apply configurable class decorators synchronously to a base resolver with `createDynamicResolver(BaseResolver, decorators)` from `@nest-boot/graphql` inside `ConfigurableModuleBuilder.setExtras(...)`.

## 4. Schema & Client Verification Checklist

1. Start or build the server / run tests that emit `schema.gql`, and inspect the diff in `schema.gql` for unintended nullable shifts, duplicate type names, or unexposed `Ref<T>` fields.
2. Regenerate typed client artifacts (`pnpm --filter <client> codegen`) whenever `schema.gql` or client GraphQL documents change—never hand-edit generated `gql.ts` / `graphql.ts` files.
3. Verify list queries pass explicit `first` (for example `first: 30`), omit nested 1:N connections on list views to stay well below `maxComplexity: 1000`, and pass programmatic constraints via `filter` rather than string-concatenated `query`.
