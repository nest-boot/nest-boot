import "reflect-metadata";

import { QueryOrder, Reference, ReferenceKind } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { BaseEntity } from "@nest-boot/database";

import { fixtureId } from "../test/fixture-id.js";
import { ConnectionQueryBuilder } from "./connection-query-builder.js";
import { OrderDirection } from "./enums/index.js";
import { GRAPHQL_CONNECTION_METADATA } from "./graphql-connection.constants.js";
import type {
  ConnectionFieldOptions,
  ConnectionMetadata,
  FieldOptions,
} from "./interfaces/index.js";
import type { ConnectionClass } from "./types/index.js";
import { decodeCursor } from "./utils/decode-cursor.util.js";
import { encodeCursor } from "./utils/encode-cursor.util.js";
import { createFilter } from "./utils/index.js";

class Author extends BaseEntity {
  name!: string | null;
}

class CursorBook extends BaseEntity {
  title!: string;
  subtitle!: string | null;
  isbn!: string;
  dueDate!: string;
  priority!: number | null;
  published!: boolean;
  customScalar!: unknown;
  author!: Author | null;
}

class CursorBookConnection {}

export interface MockPropertyMetadata {
  kind?: ReferenceKind;
  type?: string;
  runtimeType?: string;
  nullable?: boolean;
  lazy?: boolean;
  formula?: () => string;
  persist?: boolean;
}

export interface MockEntityMetadata {
  virtual?: boolean;
  properties: Record<string, MockPropertyMetadata | undefined>;
  root?: MockEntityMetadata;
}

const baseProperties: Record<string, MockPropertyMetadata> = {
  id: { kind: ReferenceKind.SCALAR, runtimeType: "string" },
  createdAt: { kind: ReferenceKind.SCALAR, runtimeType: "Date" },
  updatedAt: { kind: ReferenceKind.SCALAR, runtimeType: "Date" },
};

/**
 * Registers connection metadata for cursor range bound unit tests.
 */
function registerConnectionMetadata() {
  const titleField = {
    field: "title",
    type: "string",
    filterable: true,
    sortable: true,
  } satisfies FieldOptions<CursorBook, "string">;
  const isbnField = {
    field: "isbn",
    type: "string",
    filterable: true,
    sortable: true,
  } satisfies FieldOptions<CursorBook, "string">;
  const authorNameField = {
    field: "author_name",
    replacement: "author.name",
    type: "string",
    filterable: true,
    sortable: true,
  } satisfies FieldOptions<CursorBook, "string", "author.name", "author_name">;
  const fieldOptionsMap = new Map<string, ConnectionFieldOptions<CursorBook>>([
    ["title", titleField],
    ["isbn", isbnField],
    ["author_name", authorNameField],
  ]);
  const { filterQuerySchema } = createFilter("CursorBook", fieldOptionsMap);

  Reflect.defineMetadata(
    GRAPHQL_CONNECTION_METADATA,
    {
      entityClass: CursorBook,
      fieldOptionsMap,
      filterQuerySchema,
    } satisfies ConnectionMetadata<CursorBook>,
    CursorBookConnection,
  );
}

/**
 * Builds a mock SQL entity manager with configurable metadata and null ordering.
 * @param options - Metadata, platform, and return rows configuration.
 * @param options.rows - Rows returned from `find`.
 * @param options.nullsLowest - Whether `ASC` sorts `NULL` before non-null values.
 * @param options.metadata - Mocked MikroORM entity metadata.
 * @returns Entity manager double and `find` spy.
 */
function createMockManager({
  rows = [],
  nullsLowest = false,
  metadata = { virtual: false, properties: { ...baseProperties } },
}: {
  rows?: object[];
  nullsLowest?: boolean;
  metadata?: MockEntityMetadata;
} = {}) {
  const find = vi.fn().mockResolvedValue(rows);
  return {
    entityManager: {
      find,
      getMetadata: () => metadata,
      getPlatform: () => ({ sortsNullsLowest: () => nullsLowest }),
    } as unknown as SqlEntityManager,
    find,
  };
}

const timestamp = "2026-01-01T00:00:00.000Z";
const connection =
  CursorBookConnection as unknown as ConnectionClass<CursorBook>;

describe("ConnectionQueryBuilder metadata-driven cursor bounds and validation", () => {
  beforeEach(() => {
    registerConnectionMetadata();
  });

  it.each(["createdAt", "updatedAt"] as const)(
    "adds bidirectional inclusive bounds for BaseEntity.%s from entity metadata",
    async (field) => {
      const cursor = encodeCursor({ id: fixtureId(10), value: timestamp });
      for (const [args, rangeOp, strictOp, queryOrder] of [
        [
          {
            first: 2,
            after: cursor,
            orderBy: { field: field as never, direction: OrderDirection.DESC },
          },
          "$lte",
          "$lt",
          QueryOrder.DESC,
        ],
        [
          {
            first: 2,
            after: cursor,
            orderBy: { field: field as never, direction: OrderDirection.ASC },
          },
          "$gte",
          "$gt",
          QueryOrder.ASC,
        ],
        [
          {
            last: 2,
            before: cursor,
            orderBy: { field: field as never, direction: OrderDirection.ASC },
          },
          "$lte",
          "$lt",
          QueryOrder.DESC,
        ],
        [
          {
            last: 2,
            before: cursor,
            orderBy: { field: field as never, direction: OrderDirection.DESC },
          },
          "$gte",
          "$gt",
          QueryOrder.ASC,
        ],
      ] as const) {
        const { entityManager, find } = createMockManager();
        await new ConnectionQueryBuilder(
          entityManager,
          connection,
          args,
        ).query();

        expect(find).toHaveBeenCalledWith(
          CursorBook,
          {
            $and: [
              { [field]: { [rangeOp]: timestamp } },
              {
                $or: [
                  { [field]: { [strictOp]: timestamp } },
                  {
                    $and: [
                      { [field]: { $eq: timestamp } },
                      { id: { [strictOp]: fixtureId(10) } },
                    ],
                  },
                ],
              },
            ],
          },
          expect.objectContaining({
            limit: 3,
            orderBy: [{ [field]: queryOrder }, { id: queryOrder }],
          }),
        );
      }
    },
  );

  it("adds bidirectional inclusive bounds and omits IS NULL for metadata-backed NOT NULL root scalars", async () => {
    const metadata: MockEntityMetadata = {
      virtual: false,
      properties: {
        ...baseProperties,
        title: { kind: ReferenceKind.SCALAR, runtimeType: "string" },
      },
    };
    const { entityManager, find } = createMockManager({ metadata });

    await new ConnectionQueryBuilder(entityManager, connection, {
      first: 2,
      after: encodeCursor({ id: fixtureId(3), value: "M" }),
      orderBy: { field: "title" as never, direction: OrderDirection.ASC },
    }).query();

    expect(find).toHaveBeenCalledWith(
      CursorBook,
      {
        $and: [
          { title: { $gte: "M" } },
          {
            $or: [
              { title: { $gt: "M" } },
              {
                $and: [{ title: { $eq: "M" } }, { id: { $gt: fixtureId(3) } }],
              },
            ],
          },
        ],
      },
      expect.objectContaining({
        orderBy: [{ title: QueryOrder.ASC }, { id: QueryOrder.ASC }],
      }),
    );
  });

  it.each([
    {
      label: "nullable root scalar",
      field: "subtitle",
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
      boundsOnNullsFirst: true,
    },
    {
      label: "STI subclass-only column nullable on root table",
      field: "isbn",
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
      boundsOnNullsFirst: true,
    },
    {
      label: "virtual SQL entity column",
      field: "title",
      metadata: {
        virtual: true,
        properties: {
          ...baseProperties,
          title: { kind: ReferenceKind.SCALAR, runtimeType: "string" },
        },
      } satisfies MockEntityMetadata,
      boundsOnNullsFirst: true,
    },
    {
      label: "unmapped property missing from metadata",
      field: "title",
      metadata: {
        virtual: false,
        properties: { ...baseProperties },
      } satisfies MockEntityMetadata,
      boundsOnNullsFirst: false,
    },
    {
      label: "SQL formula scalar",
      field: "title",
      metadata: {
        virtual: false,
        properties: {
          ...baseProperties,
          title: {
            kind: ReferenceKind.SCALAR,
            runtimeType: "string",
            formula: () => "lower(title)",
          },
        },
      } satisfies MockEntityMetadata,
      boundsOnNullsFirst: false,
    },
    {
      label: "non-persisted scalar",
      field: "title",
      metadata: {
        virtual: false,
        properties: {
          ...baseProperties,
          title: {
            kind: ReferenceKind.SCALAR,
            runtimeType: "string",
            persist: false,
          },
        },
      } satisfies MockEntityMetadata,
      boundsOnNullsFirst: false,
    },
    {
      label: "many-to-one relation property",
      field: "author",
      metadata: {
        virtual: false,
        properties: {
          ...baseProperties,
          author: { kind: ReferenceKind.MANY_TO_ONE },
        },
      } satisfies MockEntityMetadata,
      boundsOnNullsFirst: false,
    },
    {
      label: "relation dot-path",
      field: "author.name",
      metadata: {
        virtual: false,
        properties: {
          ...baseProperties,
          "author.name": { kind: ReferenceKind.SCALAR, runtimeType: "string" },
        },
      } satisfies MockEntityMetadata,
      boundsOnNullsFirst: false,
    },
  ])(
    "classifies $label accurately under NULLS FIRST and NULLS LAST",
    async ({ field, metadata, boundsOnNullsFirst }) => {
      const cursor = encodeCursor({ id: fixtureId(5), value: "M" });

      const asc = createMockManager({ metadata, nullsLowest: false });
      await new ConnectionQueryBuilder(asc.entityManager, connection, {
        first: 2,
        after: cursor,
        orderBy: { field: field as never, direction: OrderDirection.ASC },
      }).query();
      const ascWhere = asc.find.mock.calls[0]?.[1] as Record<string, unknown>;
      expect(ascWhere).not.toHaveProperty("$and");
      expect(ascWhere.$or).toHaveLength(3);

      const desc = createMockManager({ metadata, nullsLowest: false });
      await new ConnectionQueryBuilder(desc.entityManager, connection, {
        first: 2,
        after: cursor,
        orderBy: { field: field as never, direction: OrderDirection.DESC },
      }).query();
      const descWhere = desc.find.mock.calls[0]?.[1] as Record<string, unknown>;
      if (boundsOnNullsFirst) {
        expect(descWhere).toEqual({
          $and: [
            { [field]: { $lte: "M" } },
            {
              $or: [
                { [field]: { $lt: "M" } },
                {
                  $and: [
                    { [field]: { $eq: "M" } },
                    { id: { $lt: fixtureId(5) } },
                  ],
                },
              ],
            },
          ],
        });
      } else {
        expect(descWhere).not.toHaveProperty("$and");
        expect(descWhere.$or).toHaveLength(2);
      }
    },
  );

  it("validates cursor value types and nullability from connection fields and entity property metadata before querying", async () => {
    const metadata: MockEntityMetadata = {
      virtual: false,
      properties: {
        ...baseProperties,
        title: { kind: ReferenceKind.SCALAR, runtimeType: "string" },
        subtitle: {
          kind: ReferenceKind.SCALAR,
          runtimeType: "string",
          nullable: true,
        },
        dueDate: {
          kind: ReferenceKind.SCALAR,
          type: "DateType",
          runtimeType: "string",
        },
        priority: {
          kind: ReferenceKind.SCALAR,
          runtimeType: "number",
          nullable: true,
        },
        published: { kind: ReferenceKind.SCALAR, runtimeType: "boolean" },
        customScalar: {
          kind: ReferenceKind.SCALAR,
          runtimeType: "unknown",
          nullable: true,
        },
        computedNumber: {
          kind: ReferenceKind.SCALAR,
          runtimeType: "number",
          formula: () => "1",
        },
      },
    };
    const { entityManager, find } = createMockManager({ metadata });

    for (const [field, badValue] of [
      ["createdAt", "not-a-date"],
      ["updatedAt", "2026-02-30"],
      ["updatedAt", null],
      ["dueDate", "not-a-date"],
      ["dueDate", null],
      ["title", null],
      ["title", 42],
      ["subtitle", 42],
      ["author.name", 42],
      ["priority", "42"],
      ["published", "true"],
      ["published", null],
    ] as const) {
      expect(
        () =>
          new ConnectionQueryBuilder(entityManager, connection, {
            first: 1,
            after: encodeCursor({ id: fixtureId(1), value: badValue }),
            orderBy: { field: field as never, direction: OrderDirection.ASC },
          }),
      ).toThrow(
        expect.objectContaining({
          name: "GraphQLError",
          extensions: { code: "BAD_USER_INPUT" },
        }),
      );
    }
    expect(find).not.toHaveBeenCalled();

    for (const [field, goodValue] of [
      ["dueDate", "2026-12-08"],
      ["subtitle", "sub"],
      ["subtitle", null],
      ["priority", 3],
      ["priority", null],
      ["published", true],
      ["customScalar", "text"],
      ["customScalar", 7],
      ["customScalar", false],
      ["computedNumber", "unconstrained-formula-cursor"],
    ] as const) {
      await new ConnectionQueryBuilder(entityManager, connection, {
        first: 1,
        after: encodeCursor({ id: fixtureId(1), value: goodValue }),
        orderBy: { field: field as never, direction: OrderDirection.ASC },
      }).query();
    }
    expect(find).toHaveBeenCalledTimes(10);
  });

  it("preserves server scope, client filters, uncoursored pages, and ID-only cursors", async () => {
    const { entityManager, find } = createMockManager();
    const after = encodeCursor({ id: fixtureId(10), value: timestamp });
    const where = { isbn: "978" };
    const filter = { title: { $eq: "Book" } };

    await new ConnectionQueryBuilder(
      entityManager,
      connection,
      {
        first: 2,
        after,
        filter,
        orderBy: {
          field: "createdAt" as never,
          direction: OrderDirection.DESC,
        },
      },
      { where },
    ).query();

    expect(find).toHaveBeenNthCalledWith(
      1,
      CursorBook,
      {
        $and: [
          {
            $and: [
              { createdAt: { $lte: timestamp } },
              {
                $or: [
                  { createdAt: { $lt: timestamp } },
                  {
                    $and: [
                      { createdAt: { $eq: timestamp } },
                      { id: { $lt: fixtureId(10) } },
                    ],
                  },
                ],
              },
            ],
          },
          where,
          filter,
        ],
      },
      expect.objectContaining({
        limit: 3,
        orderBy: [{ createdAt: QueryOrder.DESC }, { id: QueryOrder.DESC }],
      }),
    );

    await new ConnectionQueryBuilder(
      entityManager,
      connection,
      {
        first: 2,
        orderBy: {
          field: "createdAt" as never,
          direction: OrderDirection.DESC,
        },
      },
      { where },
    ).query();

    expect(find).toHaveBeenNthCalledWith(
      2,
      CursorBook,
      where,
      expect.objectContaining({
        limit: 3,
        orderBy: [{ createdAt: QueryOrder.DESC }, { id: QueryOrder.DESC }],
      }),
    );

    await new ConnectionQueryBuilder(
      entityManager,
      connection,
      { first: 2, after: encodeCursor({ id: fixtureId(10) }) },
      { where },
    ).query();

    expect(find).toHaveBeenNthCalledWith(
      3,
      CursorBook,
      { $and: [{ id: { $lt: fixtureId(10) } }, where] },
      expect.objectContaining({ limit: 3, orderBy: [{ id: QueryOrder.DESC }] }),
    );

    expect(
      () => new ConnectionQueryBuilder(entityManager, connection, { first: 0 }),
    ).toThrow(
      expect.objectContaining({ extensions: { code: "BAD_USER_INPUT" } }),
    );
  });

  it("enforces sort field exclusion guards, lazy/path populate, projections, and Reference cursor extraction", async () => {
    const metadata: MockEntityMetadata = {
      properties: {
        ...baseProperties,
        id: { kind: ReferenceKind.SCALAR, runtimeType: "string", lazy: true },
        title: {
          kind: ReferenceKind.SCALAR,
          runtimeType: "string",
          lazy: true,
        },
        isbn: {
          kind: ReferenceKind.SCALAR,
          runtimeType: "string",
          lazy: false,
        },
      },
    };
    const { entityManager, find } = createMockManager({ metadata });

    for (const [orderByField, excluded, shouldThrow] of [
      ["id", "id", true],
      ["author.name", "id", true],
      ["author.name", "author", true],
      ["author.name", "author.name", true],
      ["authorName", "author", false],
      ["title", "isbn", false],
    ] as const) {
      const build = () =>
        new ConnectionQueryBuilder(
          entityManager,
          connection,
          {
            first: 1,
            orderBy: {
              field: orderByField as never,
              direction: OrderDirection.ASC,
            },
          },
          { exclude: [excluded as never] },
        );
      if (shouldThrow) {
        expect(build).toThrow(
          "Connection find options cannot exclude a pagination sort field.",
        );
      } else {
        expect(build).not.toThrow();
      }
    }

    find.mockClear();
    await new ConnectionQueryBuilder(
      entityManager,
      connection,
      {
        first: 1,
        orderBy: { field: "title" as never, direction: OrderDirection.ASC },
      },
      { populate: ["author" as never, "title" as never] },
    ).query();
    expect(find).toHaveBeenLastCalledWith(
      CursorBook,
      {},
      expect.objectContaining({ populate: ["author", "title"] }),
    );

    find.mockClear();
    await new ConnectionQueryBuilder(entityManager, connection, {
      first: 1,
    }).query();
    expect(find.mock.calls[0]?.[2]).not.toHaveProperty("populate");

    find.mockClear();
    await new ConnectionQueryBuilder(entityManager, connection, {
      first: 1,
      orderBy: { field: "isbn" as never, direction: OrderDirection.ASC },
    }).query();
    expect(find.mock.calls[0]?.[2]).not.toHaveProperty("populate");

    find.mockClear();
    await new ConnectionQueryBuilder(
      entityManager,
      connection,
      {
        first: 1,
        orderBy: {
          field: "author.name" as never,
          direction: OrderDirection.ASC,
        },
      },
      { fields: ["title", "id"] as never },
    ).query();
    expect(find.mock.calls[0]?.[2]).not.toHaveProperty("populate");
    expect(find.mock.calls[0]?.[2]).toMatchObject({
      fields: ["title", "id", "author.name"],
    });

    const authorEntity = Object.assign(new Author(), {
      id: fixtureId(99),
      name: "Ada",
    });
    const authorRef = Object.assign(Object.create(Reference.prototype), {
      unwrap: () => authorEntity,
    }) as Reference<Author>;
    const rows = [
      { id: fixtureId(1), author: authorRef },
      { id: fixtureId(2), author: null },
      { id: fixtureId(3), author: "invalid-primitive" },
      { id: fixtureId(4), author: { name: undefined } },
    ];
    const refManager = createMockManager({ rows });
    const page = await new ConnectionQueryBuilder(
      refManager.entityManager,
      connection,
      {
        first: 4,
        orderBy: {
          field: "author.name" as never,
          direction: OrderDirection.ASC,
        },
      },
    ).query();
    expect(refManager.find).toHaveBeenCalledWith(
      CursorBook,
      {},
      expect.objectContaining({ populate: ["author.name"] }),
    );
    expect(
      page.edges.map(
        (e) =>
          decodeCursor(e.cursor, { field: "author.name", type: "string" })
            .value,
      ),
    ).toEqual(["Ada", null, null, null]);
    expect(page.pageInfo).toEqual({
      hasNextPage: false,
      hasPreviousPage: false,
      startCursor: page.edges[0]?.cursor,
      endCursor: page.edges[3]?.cursor,
    });

    const emptyBackward = await new ConnectionQueryBuilder(
      createMockManager({ rows: [] }).entityManager,
      connection,
      { last: 2 },
    ).query();
    expect(emptyBackward.pageInfo).toEqual({
      hasNextPage: false,
      hasPreviousPage: false,
      startCursor: null,
      endCursor: null,
    });
  });
});
