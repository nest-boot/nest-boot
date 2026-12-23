import { isDeepStrictEqual } from "node:util";

import { type FilterQuery, isSubquery, Utils } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import type { BaseEntity } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";
import DataLoader from "dataloader";
import { groupBy } from "lodash-es";

import { ConnectionQueryBuilder } from "./connection-query-builder.js";
import type { ConnectionFindOptions } from "./interfaces/connection-find-options.interface.js";
import type {
  ConnectionArgsInterface,
  ConnectionResult,
  CountArgsInterface,
} from "./interfaces/index.js";
import type { Count } from "./objects/count.object.js";
import type { ConnectionCountOptions } from "./types/connection-count-options.type.js";
import type { ConnectionClass } from "./types/index.js";
import { countByParents } from "./utils/count-by-parents.util.js";
import { countConnection } from "./utils/count-connection.util.js";
import { getConnectionEntityManager } from "./utils/get-connection-entity-manager.util.js";
import { getConnectionMetadata } from "./utils/get-connection-metadata.util.js";
import { getConnectionWhere } from "./utils/get-connection-where.util.js";
import { parentWhere } from "./utils/parent-where.util.js";
import { resolveParentScope } from "./utils/resolve-parent-scope.util.js";

interface ParentScope {
  parent: BaseEntity;
  field: string;
}

interface PendingBatch {
  matches: (query: object) => boolean;
  load: (id: string, limit: number) => Promise<unknown>;
}

/**
 * A QueryBuilder's private SQL state is invisible to isDeepStrictEqual.
 * @param value - A query condition or filter parameter.
 * @returns Whether the condition contains a MikroORM subquery.
 */
function hasSubquery(value: unknown): boolean {
  if (isSubquery(value)) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.some(hasSubquery);
  }
  return (
    Utils.isPlainObject(value) &&
    Reflect.ownKeys(value).some((key) => hasSubquery(Reflect.get(value, key)))
  );
}

interface PendingReads<Entity extends BaseEntity> {
  em: SqlEntityManager;
  connection: ConnectionClass<Entity>;
  sameScope: () => boolean;
  searches: Map<string, FilterQuery<Entity> | null>;
  batches: Set<PendingBatch>;
}

/**
 * Returns the requested slice when another alias loaded a larger page.
 * @template Entity - Connection node.
 * @param page - Largest page requested for this parent.
 * @param limit - Requested number of edges.
 * @param forward - Whether the request uses first.
 * @returns The alias's own page and cursor boundaries.
 */
function slicePage<Entity>(
  page: ConnectionResult<Entity>,
  limit: number,
  forward: boolean,
): ConnectionResult<Entity> {
  if (page.edges.length <= limit) {
    return page;
  }
  const edges = forward ? page.edges.slice(0, limit) : page.edges.slice(-limit);
  return {
    edges,
    pageInfo: {
      hasNextPage: forward || page.pageInfo.hasNextPage,
      hasPreviousPage: !forward || page.pageInfo.hasPreviousPage,
      startCursor: edges[0].cursor,
      endCursor: edges[edges.length - 1].cursor,
    },
  };
}

/** Shares concurrent reads only until the current batch is dispatched. */
export class ConnectionBatcher<Entity extends BaseEntity> {
  private readonly pending = new WeakMap<
    SqlEntityManager,
    PendingReads<Entity>
  >();

  /**
   * Shares identical pages and combines compatible parent pages.
   * @template Hint - Relations to populate.
   * @template Fields - Fields to select.
   * @template Excludes - Fields to exclude.
   * @param connection - Connection definition.
   * @param args - Client pagination and filters.
   * @param options - Additional service restrictions.
   * @param scope - Optional parent constraint.
   * @returns The requested page.
   */
  async find<
    Hint extends string,
    Fields extends string,
    Excludes extends string,
  >(
    connection: ConnectionClass<Entity>,
    args: ConnectionArgsInterface<Entity>,
    options: ConnectionFindOptions<Entity, Hint, Fields, Excludes> = {},
    scope?: ParentScope,
  ): Promise<ConnectionResult<Entity>> {
    const em = getConnectionEntityManager();
    const { field, id, canBatch } = resolveParentScope(em, connection, scope);
    const reads =
      !canBatch ||
      options.lockMode != null ||
      options.flags ||
      options.groupBy ||
      options.having ||
      options.cache ||
      options.signal ||
      options.refresh ||
      options.disableIdentityMap
        ? undefined
        : this.getReads(em, connection);
    const builder = new ConnectionQueryBuilder(
      em,
      connection,
      args,
      options,
      reads?.searches,
    );
    const single = (key?: string, size = builder.limit) =>
      builder.query(
        field && key ? parentWhere(field, key, builder.where) : builder.where,
        size,
      );
    if (
      !reads ||
      [builder.where, options.filters, options.populateFilter].some(hasSubquery)
    ) {
      return await single(id);
    }
    const page = await this.load(
      reads,
      { op: "find", field, ...builder.batchKey },
      id,
      async (ids, size) => {
        if (!field || ids.length === 1) {
          return [await single(ids[0], size)];
        }
        if (!(await this.hasJoinedFilters(em, connection, options.filters))) {
          const pages = await builder.queryByParent(field, ids, size);
          if (pages) {
            return pages;
          }
        }
        return await Promise.all(ids.map((key) => single(key, size)));
      },
      builder.limit,
    );
    return slicePage(page, builder.limit, builder.forward);
  }

  /**
   * Shares counts with the same scope, except for per-row authorization callbacks.
   * @param connection - Connection definition.
   * @param args - Client search and filters.
   * @param options - Additional service restrictions.
   * @param scope - Optional parent constraint.
   * @returns The bounded count for this scope.
   */
  async count(
    connection: ConnectionClass<Entity>,
    args: CountArgsInterface<Entity>,
    options: ConnectionCountOptions<Entity> = {},
    scope?: ParentScope,
  ): Promise<Count> {
    const em = getConnectionEntityManager();
    const { field, id, canBatch } = resolveParentScope(em, connection, scope);
    const reads =
      canBatch && !options.assertMatch
        ? this.getReads(em, connection)
        : undefined;
    const { where: restriction, ...readOptions } = options;
    const metadata = getConnectionMetadata(connection);
    const where = getConnectionWhere(
      metadata,
      em.getMetadata(metadata.entityClass),
      args,
      restriction,
      reads?.searches,
    );
    const single = (key?: string) =>
      countConnection(
        em,
        connection,
        field && key ? parentWhere(field, key, where) : where,
        readOptions,
      );
    if (!reads || [where, options.filters].some(hasSubquery)) {
      return await single(id);
    }
    return await this.load(
      reads,
      { op: "count", field, where, options: readOptions },
      id,
      async (ids) => {
        if (!field || ids.length === 1) {
          return [await single(id)];
        }
        if (await this.hasJoinedFilters(em, connection, options.filters)) {
          return await Promise.all(ids.map(single));
        }
        return await countByParents(
          em,
          connection,
          field,
          ids,
          where,
          readOptions,
        );
      },
    );
  }

  // Automatic relation filters can change which rows qualify before LIMIT.
  private async hasJoinedFilters(
    em: SqlEntityManager,
    connection: ConnectionClass<Entity>,
    filters: ConnectionCountOptions<Entity>["filters"],
  ) {
    const { entityClass } = getConnectionMetadata(connection);
    const hints = await em.preparePopulate(entityClass, { filters });
    return hints.some((hint) => hint.filter);
  }

  private getReads(
    em: SqlEntityManager,
    connection: ConnectionClass<Entity>,
  ): PendingReads<Entity> {
    const current = this.pending.get(em);
    if (current?.connection === connection && current.sameScope()) {
      return current;
    }
    const request = RequestContext.current();
    const session = em.getSessionContext();
    const transaction = em.getTransactionContext();
    const schema = em.schema;
    const sameScope = () =>
      RequestContext.current() === request &&
      getConnectionEntityManager() === em &&
      em.getSessionContext() === session &&
      em.getTransactionContext() === transaction &&
      em.schema === schema;
    return {
      em,
      connection,
      sameScope,
      searches: new Map(),
      batches: new Set(),
    };
  }

  private async load<T>(
    reads: PendingReads<Entity>,
    query: object,
    id: string | undefined,
    execute: (keys: readonly string[], size: number) => Promise<T[]>,
    limit = 0,
  ): Promise<T> {
    const key = id ?? "";
    const { em, batches, sameScope } = reads;
    for (const batch of batches) {
      if (batch.matches(query)) {
        return (await batch.load(key, limit)) as T;
      }
    }

    const assertScope = () => {
      if (!sameScope()) {
        throw new Error(
          "Database context changed during a batched connection read.",
        );
      }
    };
    // Different aliases of one parent can share its largest requested page.
    // Group by that maximum so unrelated parents never fetch extra rows.
    const sizes = new Map<string, number>();
    const loader = new DataLoader<string, T>(async (keys) => {
      batches.delete(batch);
      if (!batches.size && this.pending.get(em) === reads) {
        this.pending.delete(em);
      }
      assertScope();
      const groups = groupBy(keys, (key) => sizes.get(key));
      const results = new Map<string, T>();
      await Promise.all(
        Object.entries(groups).map(async ([size, ids]) => {
          const rows = await execute(ids, Number(size));
          ids.forEach((id, index) => results.set(id, rows[index]));
        }),
      );
      assertScope();
      return keys.map((key) => results.get(key) as T);
    });
    const batch: PendingBatch = {
      matches: (next) => isDeepStrictEqual(query, next),
      load: (key, size) => {
        sizes.set(key, Math.max(sizes.get(key) ?? 0, size));
        return loader.load(key);
      },
    };
    batches.add(batch);
    this.pending.set(em, reads);
    return (await batch.load(key, limit)) as T;
  }
}
