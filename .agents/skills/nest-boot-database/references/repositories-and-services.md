# Repositories, Services, Batch Loading & Joins

Injected repositories follow the current request and `em.transactional()`. With `repository.withManager(fork)`, use the same fork for the transaction and flush.

A feature that owns an optional table can register its repository with `@Repository(Entity, { autoLoadEntity: false })`. Its provider resolves to null while the entity is unmapped.

## Custom Repositories (`@Repository(Entity)`)

```ts
import { LockMode } from "@mikro-orm/core";
import { EntityRepository, Repository } from "@nest-boot/database";

import { IssueSequence } from "../entities/issue-sequence.entity.js";

@Repository(IssueSequence)
export class IssueSequenceRepository extends EntityRepository<IssueSequence> {
  async lockWorkspace(workspaceId: string): Promise<boolean> {
    const row = await this.findOne(
      { workspace: workspaceId },
      { fields: ["id"], lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    return row !== null;
  }
}
```

Call `lockWorkspace` inside `em.transactional`. The lock lasts until the transaction ends. Keep the repository private unless another module needs it.

## Built-In `EntityRepository` Methods

- **`load(idOrEntity)` / `loadOrFail(idOrEntity)`**: Batches concurrent primary-key reads within one manager, database session and schema. Each batch queries the database for visible rows. By default, MikroORM reuses managed instances for those rows. Returns `null` (or throws NestJS `NotFoundException` in `loadOrFail`) for missing records or non-string IDs. On UUID columns, `load` and `loadBy` batch standard UUIDs regardless of case. Other UUID spellings run individually. Invalid input can still abort a transaction. Other string keys match exactly.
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

Coordinate writes and authorization in `@Injectable()` services. Call this helper after locking the parent issue in the same transaction so concurrent replacements serialize even when the label set is empty. The transaction flushes managed changes on success.

```ts
import { EntityManager, LockMode } from "@mikro-orm/core";
import { PreAuthorize, type Workspace } from "@nest-boot/auth";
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
    await this.em.transactional(async (em) => {
      const desired = new Set(labelIds);
      const links = await this.issueLabelAssignmentRepository.find(
        { workspace: workspace.id, issue: issueId },
        { orderBy: { id: "asc" }, lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      for (const link of links) {
        if (!desired.delete(link.label.id)) {
          em.remove(link);
        }
      }
      for (const label of [...desired].sort()) {
        em.persist(
          this.issueLabelAssignmentRepository.create({
            workspace: workspace.id,
            issue: issueId,
            label,
          }),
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
