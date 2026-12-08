# Inputs, Enums, `Ref<T>` Field Resolution & Schema Verification

## 1. Enum Registration (`enums/*.enum.ts`)

Declare every enum in `enums/<kebab>.enum.ts` and register its GraphQL type immediately in the same file, keeping the `name` identical to the TypeScript identifier:

```ts
import { registerEnumType } from "@nest-boot/graphql";

export enum WorkflowStateType {
  TRIAGE = "TRIAGE",
  BACKLOG = "BACKLOG",
  UNSTARTED = "UNSTARTED",
  STARTED = "STARTED",
  COMPLETED = "COMPLETED",
  CANCELED = "CANCELED",
  DUPLICATE = "DUPLICATE",
}

registerEnumType(WorkflowStateType, {
  name: "WorkflowStateType",
});
```

## 2. Validated Inputs (`dtos/*.input.ts`)

Pair `@InputType()` / `@Field(() => ...)` from `@nest-boot/graphql` with `@ZodField` / `ZodPartialType` from `@nest-boot/validator`:

```ts
import { Field, ID, InputType, Int, PartialType } from "@nest-boot/graphql";
import { ZodField, ZodPartialType } from "@nest-boot/validator";

@InputType()
export class CreateIssueInput {
  @Field(() => String)
  @ZodField((z) => z.string().trim().min(1).max(240))
  title!: string;

  @Field(() => ID)
  @ZodField((z) => z.uuid())
  stateId!: string;

  @Field(() => ID, { nullable: true })
  @ZodField((z) => z.uuid().nullish())
  parentId?: string | null;

  @Field(() => Int, { nullable: true })
  @ZodField((z) => z.int().min(1).max(100).nullish())
  estimate?: number | null;
}

@InputType()
export class UpdateIssueInput extends ZodPartialType(
  CreateIssueInput,
  PartialType,
) {}
```

- Distinguish patch semantics on updates: `undefined` (field omitted) preserves existing value; `null` clears a nullable column (`.nullish()` permits both, whereas `.optional()` rejects explicit `null`).

## 3. Resolving MikroORM `Ref<T>` & 1:N Relations Without N+1

Entities declare to-one associations as `Ref<Target>` (`ref: true`) without exposing raw `Ref` wrappers directly as `@Field` on the entity class. Expose the GraphQL field in `@Resolver(() => Entity)`:

- If the parent query always populates the relation (`populate: ["state"]`), return `issue.state.getEntity()`.
- If the association is loaded on demand across list edges, call `load({ dataloader: true })` so concurrent field resolutions batch into one `$in` query:

```ts
@PreAuthorize("read", Issue)
@ResolveField(() => Issue, { nullable: true })
async parent(@Parent() issue: Issue): Promise<Issue | null> {
  if (!issue.parent) {
    return null;
  }
  const parent = await issue.parent.load({
    dataloader: true,
    populate: ["state", "project"],
  });
  return parent && !parent.trashedAt ? parent : null;
}
```

- When a field belongs to Domain A's GraphQL type (`Project.issues`) but delegates to Domain B's query service (`IssueService.listProjectIssues`), place the field resolver (`ProjectIssuesResolver` with `@Resolver(() => Project)`) inside Domain B (`issue/resolvers/project-issues.resolver.ts`) so dependency direction remains one-way (`IssueModule -> ProjectModule`).
- Reusable generic resolvers in library modules can be constructed with `createDynamicResolver` / `withDynamicResolver` from `@nest-boot/graphql`.

## 4. Schema & Client Verification Checklist

1. Start or build the server / run tests that emit `schema.gql`, and inspect the diff in `schema.gql` for unintended nullable shifts, duplicate type names, or unexposed `Ref<T>` fields.
2. Regenerate typed client artifacts (`pnpm --filter <client> codegen`) whenever `schema.gql` or client GraphQL documents change—never hand-edit generated `gql.ts` / `graphql.ts` files.
3. Verify list queries pass explicit `first` (for example `first: 30`), omit nested 1:N connections on list views to stay well below `maxComplexity: 1000`, and pass programmatic constraints via `filter` rather than string-concatenated `query`.
