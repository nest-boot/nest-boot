# Repositories, Services, Batch Loading & Joins

Injected repositories follow the current request and the active `em.transactional(...)` callback automatically. Use them directly inside that callback.

A feature that owns an optional table can register its repository with `@Repository(Entity, { autoLoadEntity: false })`. Its provider resolves to null while the entity is unmapped.

## Custom Repositories (`@Repository(Entity)`)

```ts
import { EntityRepository, Repository } from "@nest-boot/database";

import { Issue } from "../entities/issue.entity.js";

@Repository(Issue)
export class IssueRepository extends EntityRepository<Issue> {
  /**
   * Checks whether `targetAncestorId` appears in `startIssueId`'s parent chain.
   * @param workspaceId - Current workspace UUID.
   * @param startIssueId - Candidate parent issue UUID.
   * @param targetAncestorId - Issue UUID being reparented.
   * @returns True when reparenting would create a cycle.
   */
  async hasAncestorPath(
    workspaceId: string,
    startIssueId: string,
    targetAncestorId: string,
  ): Promise<boolean> {
    const row = await this.getEntityManager().execute<{ found?: number }>(
      `with recursive ancestors (issue_id) as (
         select ?::uuid
         union
         select i.parent_id
         from issue i
         inner join ancestors a on i.id = a.issue_id
         where i.workspace_id = ? and i.parent_id is not null
       )
       select 1 as found from ancestors where issue_id = ?::uuid limit 1`,
      [startIssueId, workspaceId, targetAncestorId],
      "get",
    );
    return row?.found === 1;
  }
}
```

Inside `em.transactional`, `this.getEntityManager()` resolves the active SQL manager. Keep the repository private unless another module needs it.

## Built-In `EntityRepository` Methods

- **`load(idOrEntity)` / `loadOrFail(idOrEntity)`**: Batches concurrent primary-key reads within one manager, database session and schema. Each batch queries the database for visible rows. By default, MikroORM reuses managed instances for those rows. Returns `null` (or throws NestJS `NotFoundException` in `loadOrFail`) for missing records or non-string IDs. Pass IDs exactly as returned by the database. The repository passes strings unchanged into `$in`. A value rejected by the column type can fail the entire batch and abort an active transaction.
- **`findOneOrFail(where, options?)`**: Standard MikroORM query with NestJS `NotFoundException` as the default `failHandler`.
- **`chunkById(where, { limit: 500 }, async (batch) => { ... })`**: Keyset-paginated iteration (`WHERE id > lastId ORDER BY id ASC`) for bounded-memory batch jobs (`offset` and `orderBy` are intentionally excluded).
- `loadBy("status", status)` / `loadByOrFail("status", status)` return the visible row with the lowest `id` for a scalar field value. On a miss, `loadBy` returns `null` and `loadByOrFail` throws `NotFoundException` by default. `loadBy("id", id)` shares a batch with `load(id)`.
- In a repository subclass, initialize an instance field with the protected `this.createLoader<Key, Value>(batch)` helper to batch projections or computed fields. The callback receives `(em, keys, schema)`. Pass the captured `schema` to the query and return one result per key in input order, including duplicates. The loader does not cache results.

The repository uses a direct `IN` query for the primary key and simple single-field unique constraints declared in MikroORM metadata with `@Property({ unique: true })`, `@Unique()`, or `@Unique({ properties: ["email"] })`. These lookups skip sorting and `DISTINCT ON`.

For other fields, including those covered only by composite or partial unique indexes, a single value uses `ORDER BY id ASC LIMIT 1`. Multiple distinct values use PostgreSQL `DISTINCT ON` to select the lowest visible ID per value in one statement. For frequent lookups on a non-unique field in a large table, check the query plan and consider a composite index such as `(status, id)`. Use `findOne({ workspace, slug })` for composite keys.

`load`, `loadBy` and their `OrFail` variants accept two optional flags. Calls share a batch only when the lookup field and both effective flags match. Setting `disableIdentityMap` globally or per call follows the same batching rules.

- `repository.load(id, { disableIdentityMap: true })` returns a detached entity and preserves unsaved edits in the current manager.
- `repository.loadBy("email", email, { refresh: true })` refreshes a managed entity from the database and can overwrite local edits. With both flags enabled, the refresh is confined to the detached read.

Await all pending repository batches before switching identities. Batches use the schema captured at enqueue time and reject if the manager or session has changed at dispatch or on completion. Use `em.fork({ session })` for a separate unit of work when changing permissions manually.

## Transactions, Locking & Explicit Join Entities

Coordinate writes and authorization in `@Injectable()` Services:

```ts
import { EntityManager, LockMode } from "@mikro-orm/core";
import { authorize, PreAuthorize, type Workspace } from "@nest-boot/auth";
import { Injectable } from "@nestjs/common";

import { IssueLabelAssignment } from "../entities/issue-label-assignment.entity.js";
import { IssueLabelAssignmentRepository } from "../repositories/issue-label-assignment.repository.js";

@Injectable()
export class IssueLabelService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueLabelAssignmentRepository: IssueLabelAssignmentRepository,
  ) {}

  @PreAuthorize("update", IssueLabelAssignment)
  async setLabels(
    workspace: Workspace,
    issueId: string,
    labelIds: readonly string[],
  ): Promise<void> {
    await this.em.transactional(async () => {
      const uniqueIds = [...new Set(labelIds)].sort();
      await this.issueLabelAssignmentRepository.nativeDelete({
        workspace: workspace.id,
        issue: issueId,
        ...(uniqueIds.length > 0 ? { label: { $nin: uniqueIds } } : {}),
      });
      if (uniqueIds.length > 0) {
        await this.issueLabelAssignmentRepository.upsertMany(
          uniqueIds.map((labelId) => ({
            workspace: workspace.id,
            issue: issueId,
            label: labelId,
          })),
          { onConflictFields: ["issue", "label"], onConflictAction: "ignore" },
        );
      }
    });
  }
}
```

- When locking multiple rows with `LockMode.PESSIMISTIC_WRITE`, acquire locks in deterministic sorted ID order (`orderBy: { id: "asc" }`) or under a workspace sequence mutex row to prevent deadlocks.

## Event Subscribers

`DatabaseModuleOptions` omits MikroORM's root `subscribers` option so subscribers stay decoupled from the root module and support NestJS DI. Place `EventSubscriber` classes in `subscribers/<name>.subscriber.ts`, decorate with `@Injectable()`, inject `EntityManager` (plus only singleton NestJS dependencies—never direct or transitive request-scoped providers, which would defer instantiation and skip registration at bootstrap), and register in the constructor:

```ts
import {
  ChangeSetType,
  EntityManager,
  type EventSubscriber,
  type FlushEventArgs,
} from "@mikro-orm/core";
import { Workspace } from "@nest-boot/auth";
import { generatePositions } from "@nest-boot/database";
import { Injectable } from "@nestjs/common";

import { IssueStatus } from "../entities/issue-status.entity.js";
import { IssueStatusType } from "../enums/issue-status-type.enum.js";

@Injectable()
export class WorkspaceIssueStatusesSubscriber implements EventSubscriber {
  constructor(em: EntityManager) {
    em.getEventManager().registerSubscriber(this);
  }

  onFlush({ em, uow }: FlushEventArgs): void {
    for (const { entity, type } of uow.getChangeSets()) {
      if (type !== ChangeSetType.CREATE || !(entity instanceof Workspace)) {
        continue;
      }
      const status = em.create(IssueStatus, {
        name: "Backlog",
        type: IssueStatusType.BACKLOG,
        position: generatePositions()[0],
        workspace: entity,
      });
      uow.computeChangeSet(status);
    }
  }
}
```

Add the subscriber to the owning module's `providers` array (`DatabaseModule.forFeature(...)` already exposes `EntityManager`). Avoid calling `em.flush()` inside subscriber hooks; use `args.em` / `uow.computeChangeSet(...)` instead.
