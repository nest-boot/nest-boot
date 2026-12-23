/* eslint nest-boot/database-prefer-repository: "off" -- Pagination queries use the entity supplied by each connection at runtime. */
import {
  type EntityKey,
  type EntityMetadata,
  type EntityProperty,
  type FilterQuery,
  type ObjectQuery,
  QueryOrder,
  ReferenceKind,
  sql,
  Utils,
} from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { type BaseEntity, normalizeUuid } from "@nest-boot/database";
import { GraphQLError } from "graphql";
import { pick } from "lodash-es";
import type { FieldType } from "mikro-orm-filter-query-schema";

import { OrderDirection, PagingType } from "./enums/index.js";
import { CONNECTION_FIND_OPTION_KEYS } from "./graphql-connection.constants.js";
import type { ConnectionFindOptions } from "./interfaces/connection-find-options.interface.js";
import {
  ConnectionArgsInterface,
  ConnectionMetadata,
  ConnectionResult,
  EdgeInterface,
} from "./interfaces/index.js";
import { ConnectionClass } from "./types/index.js";
import { decodeCursor } from "./utils/decode-cursor.util.js";
import { encodeCursor } from "./utils/encode-cursor.util.js";
import { getConnectionMetadata } from "./utils/get-connection-metadata.util.js";
import { getConnectionWhere } from "./utils/get-connection-where.util.js";
import { parentQuery } from "./utils/parent-query.util.js";
import { resolveConnectionPagination } from "./utils/resolve-connection-pagination.util.js";

/**
 * Builds and executes paginated queries for GraphQL connections.
 *
 * Handles cursor-based pagination, including
 * - Forward and backward pagination
 * - Custom ordering with an ID tie-breaker
 * - Filter query construction from multiple sources (args, options, query string)
 * - Cursor encoding/decoding for stable pagination
 *
 * Generated connections use this builder for both ordinary and parent pages.
 * @template Entity - The entity type being queried
 * @internal
 */
export class ConnectionQueryBuilder<Entity extends BaseEntity> {
  private readonly metadata: ConnectionMetadata<Entity>;

  readonly limit: number;

  private readonly hasCursor: boolean;

  readonly forward: boolean;

  private readonly queryOrder: QueryOrder;

  private readonly orderFields: string[];

  private readonly findOptions;

  readonly where: ObjectQuery<Entity>;

  constructor(
    private readonly entityManager: SqlEntityManager,
    connectionClass: ConnectionClass<Entity>,
    args: ConnectionArgsInterface<Entity>,
    options: ConnectionFindOptions<Entity> = {},
    searches?: Map<string, ObjectQuery<Entity> | null>,
    collectionWhere?: FilterQuery<Entity>,
  ) {
    this.metadata = getConnectionMetadata(connectionClass);

    const pagination = resolveConnectionPagination(args);
    if ("error" in pagination) {
      throw new GraphQLError(pagination.error, {
        extensions: { code: "BAD_USER_INPUT" },
      });
    }
    this.limit = pagination.limit;
    this.forward = pagination.pagingType === PagingType.FORWARD;
    const field = args.orderBy?.field ?? "id";
    this.orderFields = field === "id" ? ["id"] : [field, "id"];
    const entity = this.entityManager.getMetadata(this.metadata.entityClass);
    const cursor = this.forward ? args.after : args.before;
    this.hasCursor = cursor != null;
    const ascending = args.orderBy?.direction === OrderDirection.ASC;
    this.queryOrder =
      this.forward === ascending ? QueryOrder.ASC : QueryOrder.DESC;
    this.findOptions = this.getFindOptions(options);

    this.where = getConnectionWhere(
      this.metadata,
      entity,
      args,
      options.where,
      searches,
      collectionWhere,
      this.getCursorFilterQuery(entity, cursor),
    );
  }

  /** @returns The effective query, excluding the independently batched parent and page size. */
  get batchKey() {
    return {
      where: this.where,
      options: this.findOptions,
      forward: this.forward,
      hasCursor: this.hasCursor,
    };
  }

  private getFindOptions(options: ConnectionFindOptions<Entity>) {
    return {
      ...pick(options, CONNECTION_FIND_OPTION_KEYS),
      filters: false,
      populate: false,
      orderBy: this.orderFields.map((field) => ({ [field]: this.queryOrder })),
    };
  }

  private resolveConfiguredFieldType(field: string): FieldType | undefined {
    for (const option of this.metadata.fieldOptionsMap.values()) {
      if (option.sortable && (option.replacement ?? option.field) === field) {
        return option.type;
      }
    }
    return undefined;
  }

  private resolvePropertyFieldType(
    property: EntityProperty<Entity>,
  ): FieldType | undefined {
    if (property.type === "DateType") {
      return "date";
    }
    switch (property.runtimeType) {
      case "Date":
        return "datetime";
      case "string":
        return "string";
      case "number":
        return "number";
      case "boolean":
        return "boolean";
    }
  }

  private resolveSortField(entity: EntityMetadata<Entity>, field: string) {
    const key = field as EntityKey<Entity>;
    const property = entity.properties[key];
    // A subclass-only column can be nullable on the shared STI table.
    const column = entity.root?.properties[key] ?? property;
    return {
      field,
      nonNullable: !entity.virtual && !column.nullable,
      type:
        this.resolveConfiguredFieldType(field) ??
        this.resolvePropertyFieldType(property),
    };
  }

  private getCursorFilterQuery(
    entity: EntityMetadata<Entity>,
    encoded: string | null | undefined,
  ): ObjectQuery<Entity> | null {
    if (encoded == null) {
      return null;
    }

    const field = this.orderFields[0];
    const sortField =
      field === "id" ? undefined : this.resolveSortField(entity, field);
    const idProperty = entity.properties["id" as EntityKey<Entity>];
    const cursor = decodeCursor(encoded, {
      ...sortField,
      idColumnType: idProperty.columnTypes?.[0],
    });
    const ascending = this.queryOrder === QueryOrder.ASC;
    const operator = ascending ? "$gt" : "$lt";
    const id = normalizeUuid(cursor.id, idProperty) ?? cursor.id;
    const idBoundary = { id: { [operator]: id } };
    if (!sortField) {
      return idBoundary;
    }

    const value =
      normalizeUuid(
        cursor.value,
        entity.properties[field as EntityKey<Entity>],
      ) ?? cursor.value;
    const tied = { $and: [{ [field]: { $eq: value } }, idBoundary] };
    const nullsFirst =
      this.entityManager.getPlatform().sortsNullsLowest() === ascending;
    if (value === null) {
      return (
        nullsFirst ? { $or: [{ [field]: { $ne: null } }, tied] } : tied
      ) as ObjectQuery<Entity>;
    }

    const excludesNulls = nullsFirst || sortField.nonNullable;
    const strictBoundary = {
      $or: [
        { [field]: { [operator]: value } },
        tied,
        ...(excludesNulls ? [] : [{ [field]: { $eq: null } }]),
      ],
    };
    if (!excludesNulls) {
      return strictBoundary as ObjectQuery<Entity>;
    }
    const rangeOperator = ascending ? "$gte" : "$lte";
    return {
      $and: [{ [field]: { [rangeOperator]: value } }, strictBoundary],
    } as ObjectQuery<Entity>;
  }

  /**
   * Executes the paginated query and returns the connection result.
   * @param where - Effective page condition with an optional parent constraint.
   * @param limit - Largest page requested by matching aliases.
   * @returns A promise that resolves to the page of edges and its pagination info.
   */
  async query(
    where = this.where,
    limit = this.limit,
  ): Promise<ConnectionResult<Entity>> {
    const rows = await this.entityManager.find<Entity>(
      this.metadata.entityClass,
      where,
      { ...this.findOptions, limit: limit + 1 } as never,
    );
    return this.page(rows, limit);
  }

  /**
   * Reads one independently bounded page per parent in the order requested.
   * @param field - Relation to the parent on the connection node.
   * @param keys - Parent IDs, possibly repeated.
   * @param limit - Largest page requested by matching aliases.
   * @returns Pages in key order, or undefined when a hidden relation prevents grouping.
   */
  async queryByParent(
    field: EntityKey<Entity>,
    keys: readonly string[],
    limit = this.limit,
  ): Promise<ConnectionResult<Entity>[] | undefined> {
    const options = this.findOptions;
    const query = parentQuery(
      this.entityManager,
      this.metadata.entityClass,
      field,
      keys,
      this.where,
      { orderBy: options.orderBy, limit: limit + 1 },
    );
    const entity = this.metadata.entityClass;
    const relation = this.entityManager.getMetadata(entity).properties[field];
    // Keep ownership separate for nodes shared by multiple parents.
    const owners = new Map<string, string[]>();
    const usePairs = relation.kind === ReferenceKind.MANY_TO_MANY;
    if (usePairs) {
      await this.entityManager.tryFlush(entity, {});
      const pairs = await query
        .select([sql.ref("pk.id").as("parent_id"), sql.ref("page.id")])
        .execute<
          { parent_id: string | bigint; id: string | bigint }[]
        >("all", false);
      for (const pair of pairs) {
        const id = String(pair.id);
        const parents = owners.get(id) ?? [];
        parents.push(String(pair.parent_id));
        owners.set(id, parents);
      }
      if (!owners.size) {
        return keys.map(() => this.page([], limit));
      }
    }
    // Materialize the bounded ID list once so large batches can still use the primary-key index.
    const where = usePairs
      ? { $and: [this.where, { id: { $in: [...owners.keys()] } }] }
      : { id: sql`any(array(${query.select(sql.ref("page.id")).toRaw()}))` };
    const rows = await this.entityManager.find<Entity>(
      entity,
      where as never,
      options as never,
    );
    const groups = new Map<string, Entity[]>();
    for (const row of rows) {
      let parents = owners.get(row.id);
      if (!parents) {
        const parent: unknown = Utils.extractPK(Reflect.get(row, field));
        if (typeof parent !== "string" && typeof parent !== "bigint") {
          return undefined;
        }
        parents = [String(parent)];
      }
      for (const key of parents) {
        const group = groups.get(key) ?? [];
        group.push(row);
        groups.set(key, group);
      }
    }
    return keys.map((key) => this.page(groups.get(key) ?? [], limit));
  }

  private page(rows: Entity[], limit: number): ConnectionResult<Entity> {
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    if (!this.forward) {
      page.reverse();
    }
    const field = this.orderFields[0];
    const edges = page.map<EdgeInterface<Entity>>((node) => ({
      node,
      cursor: encodeCursor({
        id: node.id,
        ...(field !== "id" && { value: Reflect.get(node, field) ?? null }),
      }),
    }));

    return {
      edges,
      pageInfo: {
        hasNextPage: this.forward ? hasMore : this.hasCursor,
        hasPreviousPage: this.forward ? this.hasCursor : hasMore,
        startCursor: edges.at(0)?.cursor ?? null,
        endCursor: edges.at(-1)?.cursor ?? null,
      },
    };
  }
}
