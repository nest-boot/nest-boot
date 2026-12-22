# @nest-boot/history

Capture full snapshots of a Nest Boot entity in PostgreSQL or PGlite.

```ts
import { Entity } from "@mikro-orm/decorators/legacy";
import { createHistoryEntity } from "@nest-boot/history";

import { Issue } from "./issue.entity.js";

@Entity()
export class IssueHistory extends createHistoryEntity(Issue) {}
```

Keep the existing source registration and import `HistoryModule.forFeature([IssueHistory])` from `@nest-boot/history` in the feature module. Generate and apply a database migration for the new table. The source needs no inverse relation.

For a workspace-scoped issue, read the newest snapshots first with the same ordering used by the subscriber.

```ts
const history = await em.find(
  IssueHistory,
  { workspace: workspace.id, source: issue.id },
  { orderBy: { createdAt: "desc", id: "desc" } },
);
```

The lookup index starts with the tenant column when present, followed by `source`, `createdAt` and `id`. Each row has its own ID and timestamps and a typed `source` reference. On creation, `changedFields` lists all tracked properties. On update, it lists only tracked properties present in MikroORM’s `changeSet.payload`, even for the first update of a pre-existing row.

## Selecting fields

Pass `{ include: ["title", "priority"] }` or `{ exclude: ["position"] }` as the second argument.

- The default covers persisted scalar columns and owning single-column relations. Hidden, generated, computed, collection and custom type instance properties are skipped. Use an explicit include list for sensitive models. TypeScript cannot infer all decorator options.
- Relation IDs are preserved without foreign keys to the related records. Loading a relation resolves its current target, which may have been deleted. Permanently deleting the source cascades to its history.
- One required tenant scope from `mixinTenant` (including `mixinWorkspace`) is preserved even with an include list. The source foreign key includes that scope. Nullable or multiple scopes and additional ORM row-level policies are rejected. Review any policies applied separately by migrations.

## Who changed the record and when

Use `createdAt` for the snapshot time and `id` to break ties. Snapshots use UUIDv7 by default. To customize IDs, register the history class with a `primaryKey` strategy in `DatabaseModule.forFeature`. Use increasing IDs to preserve insertion order when timestamps match.

Declare `actor` on the concrete history entity to choose the member model and session default. This example uses Nest Boot workspace authentication.

```ts
import type { Ref } from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";
import { WorkspaceMember } from "@nest-boot/auth";
import { createHistoryEntity } from "@nest-boot/history";

import { Issue } from "./issue.entity.js";

@Entity()
export class IssueHistory extends createHistoryEntity(Issue, {
  exclude: ["lastModifiedAt", "lastModifiedBy"],
}) {
  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: "set null",
    defaultRaw:
      "nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid",
  })
  actor: Ref<WorkspaceMember> | null = null;
}
```

This configuration ignores audit-only changes. A system write without a member records `null`. Deleting a member clears the reference and preserves the snapshot.

## Write behavior

The subscriber copies all tracked values from the persisted row in the source transaction, including properties omitted from a partial load. An update with no tracked properties skips the snapshot query.

The subscriber does not backfill existing records or observe native updates, direct SQL, upserts or changes made solely by database cascades. For example, when a foreign key action clears an assignee, a later title edit captures the current null assignee but lists only `title` in `changedFields`.

Registered snapshots ignore ordinary ORM change tracking. Use database grants to restrict direct edits and deletions. Review migrations when changing source columns, especially when adding required fields to a populated history table.
