/* eslint nest-boot/database-prefer-repository: "off" -- Pagination queries use the entity supplied by each connection at runtime. */
import {
  type EntityKey,
  type FilterQuery,
  type FindOptions,
  QueryOrder,
  Reference,
} from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import type { BaseEntity } from "@nest-boot/database";
import { GraphQLError } from "graphql";
import { set } from "lodash-es";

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
import { resolveConnectionPagination } from "./utils/resolve-connection-pagination.util.js";

/**
 * Builds and executes paginated queries for GraphQL connections.
 *
 * This class handles the complexity of cursor-based pagination including:
 * - Forward and backward pagination
 * - Custom ordering with an ID tie-breaker
 * - Filter query construction from multiple sources (args, options, query string)
 * - Cursor encoding/decoding for stable pagination
 *
 * This class is used internally by ConnectionManager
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

  private readonly limit: number;

  private readonly cursor: Cursor | null;

  private readonly forward: boolean;

  private readonly queryOrder: QueryOrder;

  private readonly orderFields: string[];

  private readonly findOptions: FindOptions<Entity, Hint, Fields, Excludes>;

  private readonly where: FilterQuery<Entity>;

  constructor(
    private readonly entityManager: SqlEntityManager,
    connectionClass: ConnectionClass<Entity>,
    args: ConnectionArgsInterface<Entity>,
    private readonly options?: ConnectionFindOptions<
      Entity,
      Hint,
      Fields,
      Excludes
    >,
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
    const cursor = this.forward ? args.after : args.before;
    this.cursor =
      cursor == null ? null : decodeCursor(cursor, args.orderBy?.field);
    const field = args.orderBy?.field ?? "id";
    this.orderFields = field === "id" ? ["id"] : [field, "id"];
    const ascending = args.orderBy?.direction === OrderDirection.ASC;
    this.queryOrder =
      this.forward === ascending ? QueryOrder.ASC : QueryOrder.DESC;
    this.findOptions = this.getFindOptions();

    this.where = getConnectionWhere(
      this.metadata,
      args,
      options?.where,
      this.getCursorFilterQuery(),
    );
  }

  private getFindOptions(): FindOptions<Entity, Hint, Fields, Excludes> {
    const options = this.options;
    for (const excluded of options?.exclude ?? []) {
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
    const field = this.orderFields[0];
    const needsPopulate =
      !options?.fields &&
      field !== "id" &&
      (field.includes(".") ||
        this.entityManager.getMetadata(this.metadata.entityClass).properties[
          field as EntityKey<Entity>
        ]?.lazy);
    return {
      ...options,
      ...(needsPopulate && {
        populate: [
          ...new Set([
            ...(Array.isArray(options?.populate) ? options.populate : []),
            field,
          ]),
        ],
      }),
      // Partial projections must still load every value used to emit the cursor.
      ...(options?.fields && {
        fields: [
          ...new Set([...options.fields, ...this.orderFields]),
        ] as unknown as typeof options.fields,
      }),
      limit: this.limit + 1,
      orderBy: this.orderFields.map((field) => set({}, field, this.queryOrder)),
    };
  }

  private getCursorFilterQuery(): FilterQuery<Entity> | null {
    const cursor = this.cursor;
    if (!cursor) {
      return null;
    }

    const ascending = this.queryOrder === QueryOrder.ASC;
    const operator = ascending ? "$gt" : "$lt";
    const idBoundary = { id: { [operator]: cursor.id } };
    const field = this.orderFields[0];
    if (field === "id") {
      return idBoundary;
    }

    const value = cursor.value;
    const tied = { $and: [set({}, field, { $eq: value }), idBoundary] };
    const nullsFirst =
      this.entityManager.getPlatform().sortsNullsLowest() === ascending;
    if (value === null) {
      return (
        nullsFirst ? { $or: [set({}, field, { $ne: null }), tied] } : tied
      ) as FilterQuery<Entity>;
    }
    return {
      $or: [
        set({}, field, { [operator]: value }),
        tied,
        ...(nullsFirst || field === "createdAt"
          ? []
          : [set({}, field, { $eq: null })]),
      ],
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
   * @returns A promise that resolves to the page of edges and its pagination info.
   */
  async query(): Promise<ConnectionResult<Entity>> {
    const rows = await this.entityManager.find<Entity>(
      this.metadata.entityClass,
      this.where as never,
      this.findOptions as never,
    );
    const hasMore = rows.length > this.limit;
    const page = rows.slice(0, this.limit);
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
