import "reflect-metadata";

import { QueryOrder, ReferenceKind } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { BaseEntity } from "@nest-boot/database";
import * as fc from "fast-check";

import { fixtureId } from "../test/fixture-id.js";
import type {
  MockEntityMetadata,
  MockPropertyMetadata,
} from "./connection-query-builder.cursor.spec.js";
import { ConnectionQueryBuilder } from "./connection-query-builder.js";
import { OrderDirection } from "./enums/index.js";
import { GRAPHQL_CONNECTION_METADATA } from "./graphql-connection.constants.js";
import type {
  ConnectionFieldOptions,
  ConnectionMetadata,
  FieldOptions,
} from "./interfaces/index.js";
import type { ConnectionClass } from "./types/index.js";
import { encodeCursor } from "./utils/encode-cursor.util.js";
import { createFilter } from "./utils/index.js";

class PropertyBook extends BaseEntity {
  title!: string;
  subtitle!: string | null;
  isbn!: string;
}

class PropertyBookConnection {}

const baseProperties: Record<string, MockPropertyMetadata> = {
  id: { kind: ReferenceKind.SCALAR, runtimeType: "string" },
  createdAt: { kind: ReferenceKind.SCALAR, runtimeType: "Date" },
  updatedAt: { kind: ReferenceKind.SCALAR, runtimeType: "Date" },
};

/**
 * Registers connection metadata for property-based cursor oracle tests.
 */
function registerMetadata() {
  const titleField = {
    field: "title",
    type: "string",
    filterable: true,
    sortable: true,
  } satisfies FieldOptions<PropertyBook, "string">;
  const isbnField = {
    field: "isbn",
    type: "string",
    filterable: true,
    sortable: true,
  } satisfies FieldOptions<PropertyBook, "string">;
  const fieldOptionsMap = new Map<string, ConnectionFieldOptions<PropertyBook>>(
    [
      ["title", titleField],
      ["isbn", isbnField],
    ],
  );
  const { filterQuerySchema } = createFilter("PropertyBook", fieldOptionsMap);

  Reflect.defineMetadata(
    GRAPHQL_CONNECTION_METADATA,
    {
      entityClass: PropertyBook,
      fieldOptionsMap,
      filterQuerySchema,
    } satisfies ConnectionMetadata<PropertyBook>,
    PropertyBookConnection,
  );
}

/**
 * Evaluates a MikroORM-shaped cursor/filter object using SQL three-valued logic.
 * @param row - Candidate entity row.
 * @param filter - Emitted `ObjectQuery` object.
 * @returns Whether the row satisfies `WHERE` in SQL.
 */
function matchesSqlFilter(
  row: Record<string, unknown>,
  filter: Record<string, unknown>,
): boolean {
  for (const [key, clause] of Object.entries(filter)) {
    if (key === "$and") {
      if (
        !(clause as Record<string, unknown>[]).every((item) =>
          matchesSqlFilter(row, item),
        )
      ) {
        return false;
      }
      continue;
    }
    if (key === "$or") {
      if (
        !(clause as Record<string, unknown>[]).some((item) =>
          matchesSqlFilter(row, item),
        )
      ) {
        return false;
      }
      continue;
    }

    if (typeof clause !== "object" || clause === null) {
      const actual = row[key];
      if (actual === null || actual !== clause) {
        return false;
      }
      continue;
    }

    const operators = Object.keys(clause);
    if (operators.some((op) => op.startsWith("$"))) {
      const actual = row[key];
      for (const [op, expected] of Object.entries(clause)) {
        if (op === "$eq") {
          if (expected === null ? actual !== null : actual !== expected) {
            return false;
          }
        } else if (op === "$ne") {
          if (expected === null ? actual === null : actual === expected) {
            return false;
          }
        } else if (
          actual === null ||
          expected === null ||
          typeof actual !== typeof expected
        ) {
          return false;
        } else if (
          (op === "$gt" && !((actual as number) > (expected as number))) ||
          (op === "$gte" && !((actual as number) >= (expected as number))) ||
          (op === "$lt" && !((actual as number) < (expected as number))) ||
          (op === "$lte" && !((actual as number) <= (expected as number)))
        ) {
          return false;
        }
      }
    } else {
      throw new Error("Unexpected non-scalar cursor condition");
    }
  }
  return true;
}

/**
 * Compares two rows according to SQL `ORDER BY` semantics and platform null placement.
 * @param left - First row.
 * @param right - Second row.
 * @param field - Primary sort path.
 * @param ascending - Whether effective SQL order is `ASC`.
 * @param nullsLowest - Whether `ASC` places `NULL` before non-null values.
 * @returns Negative if `left` precedes `right`, positive if after, zero if equal.
 */
function compareSqlRows(
  left: Record<string, unknown>,
  right: Record<string, unknown>,
  field: string,
  ascending: boolean,
  nullsLowest: boolean,
): number {
  const direction = ascending ? 1 : -1;
  if (field !== "id") {
    const a = left[field];
    const b = right[field];
    if (a !== b) {
      if (a === null || b === null) {
        const nullsFirst = nullsLowest === ascending;
        return a === null ? (nullsFirst ? -1 : 1) : nullsFirst ? 1 : -1;
      }
      return ((a as number) < (b as number) ? -1 : 1) * direction;
    }
  }
  const idA = left.id as string;
  const idB = right.id as string;
  return (idA < idB ? -1 : idA > idB ? 1 : 0) * direction;
}

const connection =
  PropertyBookConnection as unknown as ConnectionClass<PropertyBook>;

describe("ConnectionQueryBuilder three-valued-logic property suite", () => {
  beforeEach(() => {
    registerMetadata();
  });

  it("checks cursor IDs against the mapped primary key type", async () => {
    await fc.assert(
      fc.property(
        fc.uuid({ version: 4 }),
        fc.bigInt({ min: 0n, max: 2n ** 63n - 1n }),
        (uuid, n) => {
          for (const [column, wrongId] of [
            ["uuid", String(n)],
            ["bigint", uuid],
          ]) {
            const em = {
              getMetadata: () => ({
                properties: { id: { columnTypes: [column] } },
              }),
            } as unknown as SqlEntityManager;
            expect(
              () =>
                new ConnectionQueryBuilder(em, connection, {
                  first: 1,
                  after: encodeCursor({ id: wrongId }),
                }),
            ).toThrow("Invalid pagination cursor");
          }
        },
      ),
    );
  });

  it("matches an independent SQL three-valued-logic pagination oracle across arbitrary field shapes, ties, nulls, and directions", async () => {
    const fieldConfigs = [
      {
        field: "id",
        allowsNullData: false,
        nonNullable: true,
        metadata: {
          properties: { ...baseProperties },
        } satisfies MockEntityMetadata,
      },
      {
        field: "createdAt",
        allowsNullData: false,
        nonNullable: true,
        metadata: {
          properties: { ...baseProperties },
        } satisfies MockEntityMetadata,
      },
      {
        field: "updatedAt",
        allowsNullData: false,
        nonNullable: true,
        metadata: {
          properties: { ...baseProperties },
        } satisfies MockEntityMetadata,
      },
      {
        field: "title",
        allowsNullData: false,
        nonNullable: true,
        metadata: {
          virtual: false,
          properties: {
            ...baseProperties,
            title: { kind: ReferenceKind.SCALAR, runtimeType: "string" },
          },
        } satisfies MockEntityMetadata,
      },
      {
        field: "subtitle",
        allowsNullData: true,
        nonNullable: false,
        metadata: {
          virtual: false,
          properties: {
            ...baseProperties,
            subtitle: {
              kind: ReferenceKind.SCALAR,
              runtimeType: "string",
              nullable: true,
            },
          },
        } satisfies MockEntityMetadata,
      },
      {
        field: "isbn",
        allowsNullData: true,
        nonNullable: false,
        metadata: {
          virtual: false,
          properties: {
            ...baseProperties,
            isbn: { kind: ReferenceKind.SCALAR, runtimeType: "string" },
          },
          root: {
            virtual: false,
            properties: {
              ...baseProperties,
              isbn: {
                kind: ReferenceKind.SCALAR,
                runtimeType: "string",
                nullable: true,
              },
            },
          },
        } satisfies MockEntityMetadata,
      },
      {
        field: "title",
        allowsNullData: true,
        nonNullable: false,
        metadata: {
          virtual: true,
          properties: {
            ...baseProperties,
            title: { kind: ReferenceKind.SCALAR, runtimeType: "string" },
          },
        } satisfies MockEntityMetadata,
      },
    ] as const;

    const timestampValues = [
      "2026-01-01T00:00:01.000Z",
      "2026-01-01T00:00:02.000Z",
      "2026-01-01T00:00:03.000Z",
    ];

    await fc.assert(
      fc.property(
        fc.constantFrom(...fieldConfigs),
        fc.boolean(),
        fc.constantFrom(OrderDirection.ASC, OrderDirection.DESC),
        fc.boolean(),
        fc.integer({ min: 1, max: 4 }),
        fc.array(fc.constantFrom(0, 1, 2, null), {
          minLength: 0,
          maxLength: 9,
        }),
        async (
          config,
          nullsLowest,
          direction,
          backward,
          pageSize,
          rawSlots,
        ) => {
          const dataset = rawSlots.map((slot, index) => {
            const id = fixtureId(index + 1);
            if (config.field === "id") {
              return { id };
            }
            const normalizedSlot =
              slot === null && !config.allowsNullData ? index % 3 : slot;
            const value =
              normalizedSlot === null
                ? null
                : config.field === "createdAt" || config.field === "updatedAt"
                  ? timestampValues[normalizedSlot]
                  : `V${String(normalizedSlot)}`;
            return { id, [config.field]: value };
          });

          const ascendingOrder = direction === OrderDirection.ASC;
          const expectedIds = [...dataset]
            .sort((a, b) =>
              compareSqlRows(a, b, config.field, ascendingOrder, nullsLowest),
            )
            .map((row) => row.id);

          const sqlAscending = ascendingOrder !== backward;
          const nullsFirst = nullsLowest === sqlAscending;

          let lastWhere: Record<string, unknown> = {};
          const find = vi.fn(
            (
              _entity: unknown,
              where: Record<string, unknown>,
              findOptions: {
                limit: number;
                orderBy: Record<string, QueryOrder>[];
              },
            ) => {
              lastWhere = where;
              const matched = dataset.filter((row) =>
                matchesSqlFilter(row, where),
              );
              const primaryDir = findOptions.orderBy[0]?.[config.field];
              matched.sort((a, b) =>
                compareSqlRows(
                  a,
                  b,
                  config.field,
                  primaryDir === QueryOrder.ASC,
                  nullsLowest,
                ),
              );
              return Promise.resolve(matched.slice(0, findOptions.limit));
            },
          );
          const entityManager = {
            find,
            getMetadata: () => config.metadata,
            getPlatform: () => ({ sortsNullsLowest: () => nullsLowest }),
          } as unknown as SqlEntityManager;

          const collected: string[] = [];
          let cursor: string | undefined;
          let lastCursorValue: unknown;
          const totalPages = Math.max(
            1,
            Math.ceil(expectedIds.length / pageSize),
          );

          for (let step = 0; step < totalPages; step++) {
            const page = await new ConnectionQueryBuilder(
              entityManager,
              connection,
              {
                ...(backward
                  ? { last: pageSize, before: cursor }
                  : { first: pageSize, after: cursor }),
                orderBy: { field: config.field as never, direction },
              },
            ).query();

            if (cursor !== undefined && config.field !== "id") {
              if (lastCursorValue === null) {
                expect(lastWhere).toHaveProperty(nullsFirst ? "$or" : "$and");
              } else if (nullsFirst || config.nonNullable) {
                expect(lastWhere).toMatchObject({
                  $and: [
                    {
                      [config.field]: {
                        [sqlAscending ? "$gte" : "$lte"]: lastCursorValue,
                      },
                    },
                    { $or: expect.any(Array) },
                  ],
                });
              } else {
                expect(lastWhere).not.toHaveProperty("$and");
                expect(lastWhere).toHaveProperty("$or");
              }
            }

            const pageIds = page.edges.map((e) => e.node.id);
            if (backward) {
              collected.unshift(...pageIds);
              expect(page.pageInfo.hasNextPage).toBe(cursor !== undefined);
              expect(page.pageInfo.hasPreviousPage).toBe(
                collected.length < expectedIds.length,
              );
            } else {
              collected.push(...pageIds);
              expect(page.pageInfo.hasPreviousPage).toBe(cursor !== undefined);
              expect(page.pageInfo.hasNextPage).toBe(
                collected.length < expectedIds.length,
              );
            }

            if (page.edges.length === 0) {
              expect(page.pageInfo.startCursor).toBeNull();
              expect(page.pageInfo.endCursor).toBeNull();
              break;
            }
            const boundaryEdge = backward ? page.edges[0] : page.edges.at(-1);
            cursor = boundaryEdge?.cursor;
            lastCursorValue = boundaryEdge?.node[config.field];
          }

          expect(collected).toEqual(expectedIds);
        },
      ),
      { numRuns: 150 },
    );
  });
});
