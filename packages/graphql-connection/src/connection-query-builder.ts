/* eslint nest-boot/database-prefer-repository: "off" -- Pagination queries use the entity supplied by each connection at runtime. */
import {
  type EntityKey,
  type EntityMetadata,
  type EntityProperty,
  type FilterQuery,
  type FindOptions,
  PopulateHint,
  PopulatePath,
  QueryOrder,
  Reference,
  ReferenceKind,
  sql,
  Utils,
} from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { type BaseEntity, normalizeUuid } from "@nest-boot/database";
import { GraphQLError } from "graphql";
import { set } from "lodash-es";
import type { FieldType } from "mikro-orm-filter-query-schema";

import { OrderDirection, PagingType } from "./enums/index.js";
import type { ConnectionFindOptions } from "./interfaces/connection-find-options.interface.js";
import {
  ConnectionArgsInterface,
  ConnectionMetadata,
  ConnectionResult,
  EdgeInterface,
} from "./interfaces/index.js";
import type { Cursor } from "./types/cursor.type.js";
import { ConnectionClass } from "./types/index.js";
import { decodeCursor } from "./utils/decode-cursor.util.js";
import { encodeCursor } from "./utils/encode-cursor.util.js";
import { getConnectionMetadata } from "./utils/get-connection-metadata.util.js";
import { getConnectionWhere } from "./utils/get-connection-where.util.js";
import { parentQuery } from "./utils/parent-query.util.js";
import { resolveConnectionPagination } from "./utils/resolve-connection-pagination.util.js";

interface SortFieldResolution {
  rootScalar: boolean;
  nonNullable: boolean;
  type?: FieldType;
}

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
 * @template Hint - Type hints for population
 * @template Fields - Fields to select
 * @template Excludes - Fields to exclude
 * @internal
 */
export class ConnectionQueryBuilder<
  Entity extends BaseEntity,
  Hint extends string = never,
  Fields extends string = "*",
  Excludes extends string = never,
> {
  private readonly metadata: ConnectionMetadata<Entity>;

  readonly limit: number;

  private readonly cursor: Cursor | null;

  readonly forward: boolean;

  private readonly queryOrder: QueryOrder;

  private readonly orderFields: string[];

  private readonly sortField: SortFieldResolution | null;

  private readonly findOptions: FindOptions<Entity, Hint, Fields, Excludes>;

  readonly where: FilterQuery<Entity>;

  constructor(
    private readonly entityManager: SqlEntityManager,
    connectionClass: ConnectionClass<Entity>,
    args: ConnectionArgsInterface<Entity>,
    options?: ConnectionFindOptions<Entity, Hint, Fields, Excludes>,
    searches?: Map<string, FilterQuery<Entity> | null>,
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
    this.sortField = field === "id" ? null : this.resolveSortField(field);
    const cursor = this.forward ? args.after : args.before;
    this.cursor =
      cursor == null
        ? null
        : this.sortField
          ? decodeCursor(cursor, {
              field,
              type: this.sortField.type,
              nonNullable: this.sortField.nonNullable,
            })
          : decodeCursor(cursor);
    const ascending = args.orderBy?.direction === OrderDirection.ASC;
    this.queryOrder =
      this.forward === ascending ? QueryOrder.ASC : QueryOrder.DESC;
    const { where, ...readOptions } = options ?? {};
    this.findOptions = this.getFindOptions(readOptions);

    const entity = this.entityManager.getMetadata(this.metadata.entityClass);
    this.where = getConnectionWhere(
      this.metadata,
      entity,
      args,
      where,
      searches,
      this.getCursorFilterQuery(entity),
    );
  }

  /** @returns The effective query, excluding the independently batched parent and page size. */
  get batchKey() {
    return {
      where: this.where,
      options: this.findOptions,
      forward: this.forward,
      hasCursor: this.cursor !== null,
    };
  }

  private getFindOptions(
    options: ConnectionFindOptions<Entity, Hint, Fields, Excludes>,
  ): FindOptions<Entity, Hint, Fields, Excludes> {
    if ("populateWhere" in options) {
      throw new Error(
        "Connection queries do not support populateWhere. Use findByParent to filter a collection.",
      );
    }
    if (
      options.populate &&
      options.populate.some((path) => path === PopulatePath.INFER)
    ) {
      throw new Error(
        "Connection populate does not support $infer. Specify relation paths explicitly.",
      );
    }
    if (options.exclude) {
      for (const excluded of options.exclude) {
        if (
          this.orderFields.some(
            (field) => field === excluded || field.startsWith(excluded + "."),
          )
        ) {
          throw new Error(
            "Connection find options cannot exclude a pagination sort field.",
          );
        }
      }
    }
    const field = this.orderFields[0];
    const needsPopulate =
      !options.fields &&
      field !== "id" &&
      (field.includes(".") ||
        this.entityManager.getMetadata(this.metadata.entityClass).properties[
          field as EntityKey<Entity>
        ]?.lazy);
    return {
      ...options,
      populateWhere: PopulateHint.ALL,
      ...(needsPopulate && {
        populate: [
          ...new Set([
            ...(Array.isArray(options.populate) ? options.populate : []),
            field,
          ]),
        ],
      }),
      // Partial projections must still load every value used to emit the cursor.
      ...(options.fields && {
        fields: [
          ...new Set([...options.fields, ...this.orderFields]),
        ] as unknown as typeof options.fields,
      }),
      orderBy: this.orderFields.map((field) => set({}, field, this.queryOrder)),
    };
  }

  private resolveConfiguredFieldType(field: string): FieldType | undefined {
    for (const option of this.metadata.fieldOptionsMap.values()) {
      if ((option.replacement ?? option.field) === field) {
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
        return "date";
      case "string":
        return "string";
      case "number":
        return "number";
      case "boolean":
        return "boolean";
    }
  }

  private resolveSortField(field: string): SortFieldResolution {
    const entityMetadata = this.entityManager.getMetadata(
      this.metadata.entityClass,
    );
    const rootMetadata = entityMetadata.root ?? entityMetadata;
    const property = rootMetadata.properties[field as EntityKey<Entity>];
    const rootScalar =
      !field.includes(".") &&
      property?.kind === ReferenceKind.SCALAR &&
      !property.formula &&
      property.persist !== false;
    const nonNullable =
      rootScalar && !rootMetadata.virtual && !property.nullable;
    const type =
      this.resolveConfiguredFieldType(field) ??
      (rootScalar ? this.resolvePropertyFieldType(property) : undefined);
    return { rootScalar, nonNullable, type };
  }

  private getCursorFilterQuery(
    entity: EntityMetadata<Entity>,
  ): FilterQuery<Entity> | null {
    const cursor = this.cursor;
    if (!cursor) {
      return null;
    }

    const ascending = this.queryOrder === QueryOrder.ASC;
    const operator = ascending ? "$gt" : "$lt";
    const id =
      normalizeUuid(cursor.id, entity.properties["id" as EntityKey<Entity>]) ??
      cursor.id;
    const idBoundary = { id: { [operator]: id } };
    const field = this.orderFields[0];
    if (!this.sortField) {
      return idBoundary;
    }

    const value =
      normalizeUuid(
        cursor.value,
        entity.properties[field as EntityKey<Entity>],
      ) ?? cursor.value;
    const tied = { $and: [set({}, field, { $eq: value }), idBoundary] };
    const nullsFirst =
      this.entityManager.getPlatform().sortsNullsLowest() === ascending;
    if (value === null) {
      return (
        nullsFirst ? { $or: [set({}, field, { $ne: null }), tied] } : tied
      ) as FilterQuery<Entity>;
    }

    const { rootScalar, nonNullable } = this.sortField;
    const excludesNulls = nullsFirst || nonNullable;
    const strictBoundary = {
      $or: [
        set({}, field, { [operator]: value }),
        tied,
        ...(excludesNulls ? [] : [set({}, field, { $eq: null })]),
      ],
    };
    if (!rootScalar || !excludesNulls) {
      return strictBoundary as FilterQuery<Entity>;
    }
    const rangeOperator = ascending ? "$gte" : "$lte";
    return {
      $and: [{ [field]: { [rangeOperator]: value } }, strictBoundary],
    } as FilterQuery<Entity>;
  }

  private getSortValue(node: Entity, path: string[]): unknown {
    let value: unknown = node;
    for (const key of path) {
      if (typeof value !== "object" || value === null) {
        return null;
      }
      value = Reflect.get(Reference.unwrapReference(value), key);
    }
    return value ?? null;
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
      where as never,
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
    const { fields, ...options } = this.findOptions;
    const { query } = await parentQuery(
      this.entityManager,
      this.metadata.entityClass,
      field,
      keys,
      this.where,
      { ...options, limit: limit + 1 },
    );
    const entity = this.metadata.entityClass;
    const relation = this.entityManager.getMetadata(entity).properties[field];
    // Keep ownership separate when a node can be shared or the caller excluded its parent.
    const owners = new Map<string, string[]>();
    const usePairs =
      relation.kind === ReferenceKind.MANY_TO_MANY ||
      options.exclude?.some((path) => path === field);
    if (usePairs) {
      await this.entityManager.tryFlush(entity, options);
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
      {
        ...options,
        ...(fields && {
          fields: usePairs ? fields : [...new Set([...fields, field])],
        }),
      } as never,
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
    const path = field.split(".");
    const edges = page.map<EdgeInterface<Entity>>((node) => ({
      node,
      cursor: encodeCursor({
        id: node.id,
        ...(field !== "id" && { value: this.getSortValue(node, path) }),
      }),
    }));

    return {
      edges,
      pageInfo: {
        hasNextPage: this.forward ? hasMore : this.cursor !== null,
        hasPreviousPage: this.forward ? this.cursor !== null : hasMore,
        startCursor: edges.at(0)?.cursor ?? null,
        endCursor: edges.at(-1)?.cursor ?? null,
      },
    };
  }
}
