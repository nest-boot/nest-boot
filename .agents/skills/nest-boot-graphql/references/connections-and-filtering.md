# Cursor Connections, Filtering, Search & Standalone Counts

## 1. Define Connection Metadata (`connections/*.connection-definition.ts`)

`ConnectionBuilder` enforces **lowercase `snake_case`** on every `field` key at compile time (`SnakeCaseIdentifier`). Map `snake_case` API keys to camelCase entity properties or dot-paths via `replacement` (or supply a custom filter callback):

```ts
import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { Issue } from "../entities/issue.entity.js";
import { createIssueLabelFilter } from "../utils/create-issue-label-filter.util.js";

export const issueConnectionDefinition = new ConnectionBuilder(Issue)
  .addField({
    field: "title",
    type: "string",
    searchable: true,
    fulltext: "searchableText",
    sortable: true,
  })
  .addField({
    field: "number",
    type: "number",
    sortable: true,
  })
  .addField({
    field: "status_id",
    type: "string",
    replacement: "status.id",
  })
  .addField({
    field: "parent_id",
    type: "string",
    replacement: "parent.id",
  })
  .addField({
    field: "label_id",
    type: "string",
    replacement: createIssueLabelFilter,
  })
  .addField({
    field: "position",
    type: "string",
    filterable: false, // filterable defaults to true; disable explicitly for sort-only keys
    sortable: true,
  })
  .addField({
    field: "started_at",
    type: "date",
    replacement: "startedAt",
    sortable: true,
  })
  .addField({
    field: "created_at",
    type: "date",
    replacement: "createdAt",
    sortable: true,
  })
  .build();
```

### Key `addField` Semantics

- **`filterable` (default `true`)**: Supports `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`, `$nin`, `$and`, `$or`, `$not`, `$regex`, `$fulltext`, `$prefix`, `$contains`, `$overlap`, `$between`. Pass `filterable: false` on sort-only fields.
- **`searchable` & `fulltext`**: `searchable: true` (string fields only) enables `search-syntax` clauses in the `query` argument (for example `query: "crash status_type:STARTED"`). Pair with `fulltext: "searchableText"` (backed by `@SearchableProperty` on the entity) so both `query` and `$fulltext` automatically tokenize terms via `@nest-boot/database`'s `tokenizer`.
- **`type: "date"` whole-day expansion**: Date-only strings (`"2026-12-08"`) in `filter` expand to the caller's full local day using the `X-Timezone-Offset` HTTP header (integer minutes `UTC - local` in `[-840, 840]`, e.g. `-480` for `UTC+8`, defaulting to `0`). Full ISO timestamps remain exact instants.
- The cursor decoder accepts any string ID and preserves case. It validates the cursor structure and sort value for the requested order.
- Use `sortable: true` with an entity field or a to-one path such as `replacement: "author.name"`. Callback replacements are filter-only. Hiding the last sort key removes `orderBy` from the schema and leaves ID-descending pagination.

## 2. Create Concrete DTO Subclasses (`dtos/`)

```ts
// dtos/issue.connection.ts
import { ObjectType } from "@nest-boot/graphql";

import { issueConnectionDefinition } from "../connections/issue.connection-definition.js";

@ObjectType({ description: "Paginated connection of issues." })
export class IssueConnection extends issueConnectionDefinition.Connection {}
```

```ts
// dtos/issue-connection.args.ts
import { ArgsType } from "@nest-boot/graphql";

import { issueConnectionDefinition } from "../connections/issue.connection-definition.js";

@ArgsType()
export class IssueConnectionArgs
  extends issueConnectionDefinition.ConnectionArgs {}
```

```ts
// dtos/issue-count.args.ts
import { ArgsType } from "@nest-boot/graphql";

import { issueConnectionDefinition } from "../connections/issue.connection-definition.js";

@ArgsType()
export class IssueCountArgs extends issueConnectionDefinition.CountArgs {}
```

## 3. Query in services

Use `find` and `count` for top-level lists. Include the authenticated workspace ID in `where` even with RLS. Run compatible reads concurrently. Batching compares the combined `where` and groups parent IDs separately. Filters containing a `QueryBuilder` subquery run separately. Page filters do not restrict populated collections (`PopulateHint.ALL`). Use `findByParent` for filtered collections.

Use `IssueHistoryConnection.findByParent(issue, "source", args, { where: { workspace: workspaceId } })` for nested pages. Pass the node’s `@ManyToOne` field or the parent’s `@OneToMany` / `@ManyToMany` collection (e.g. `IssueLabelConnection.findByParent(issue, "labels", args, options)`). Keep authorization constraints in `where`. Use `countByParent` with the same scope. Compatible reads batch per operation, with independent limits per parent.

Static methods use the active transaction or request `EntityManager`. Expose pages and counts separately.

```ts
import { Count, OrderDirection } from "@nest-boot/graphql-connection";
import { Injectable } from "@nestjs/common";

import { IssueConnection } from "../dtos/issue.connection.js";
import type { IssueConnectionArgs } from "../dtos/issue-connection.args.js";
import type { IssueCountArgs } from "../dtos/issue-count.args.js";

@Injectable()
export class IssueService {
  async listIssues(workspaceId: string, args: IssueConnectionArgs) {
    return await IssueConnection.find(
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: "position",
          direction: OrderDirection.ASC,
        },
      },
      {
        where: { workspace: workspaceId },
        populate: ["status", "project"],
      },
    );
  }

  async countIssues(workspaceId: string, args: IssueCountArgs): Promise<Count> {
    return await IssueConnection.count(args, {
      where: { workspace: workspaceId },
    });
  }
}
```

- Clients **must** supply either `first` or `last` (`1..100`), pairing `after` with `first` and `before` with `last`.
- `Count` returns `{ count: Int!, precision: CountPrecision! }` (`EXACT` up to `10,000`, `AT_LEAST` when more than `10,000` rows match).

## Saved list views

Import `CustomViewModule.forFeature([IssueConnection])` from `@nest-boot/custom-view` in the domain module. Decorate the concrete connection class with `@ObjectType()`. Custom View derives the persisted resource key from its declared GraphQL name, so keep that name stable when renaming the class. A user-owned resource gets account-private views. A workspace resource gets member-owned views with optional workspace sharing. Scope comes from the registered connection entity’s ownership metadata. Matching root and nested list and count fields accept `customViewId` and apply the visible definition before the business resolver. Request search and filter conditions intersect the saved conditions. A non-null request order overrides the saved order. Supply fresh pagination arguments on list requests.

Schema transformers can use `intersectConnectionFilters(field.args.filter.type, criteria, args.filter)` from `@nest-boot/graphql-connection` to add public filter criteria to a coerced argument. The connection validates the complete predicate with the active filter scalar, including field replacements and depth limits.
