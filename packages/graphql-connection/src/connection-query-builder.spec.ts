import "reflect-metadata";

import { QueryOrder, ReferenceKind } from "@mikro-orm/core";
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

class Book extends BaseEntity {
  title!: string | null;

  isbn!: string;

  searchableTitle!: string;
}

class BookConnection {}

/**
 * Returns field options map configured for the test.
 * @returns Field options map configured for the test.
 */
function createFieldOptionsMap() {
  const titleField = {
    field: "title",
    type: "string",
    filterable: true,
    sortable: true,
    searchable: true,
    fulltext: "searchableTitle",
  } satisfies FieldOptions<Book, "string", "searchableTitle">;

  return new Map<string, ConnectionFieldOptions<Book>>([["title", titleField]]);
}

/**
 * Registers the connection field metadata used by the test.
 * @param fieldOptionsMap - Field metadata used to build the connection.
 */
function setConnectionMetadata(
  fieldOptionsMap: Map<
    string,
    ConnectionFieldOptions<Book>
  > = createFieldOptionsMap(),
) {
  const { filterQuerySchema } = createFilter("Book", fieldOptionsMap);

  Reflect.defineMetadata(
    GRAPHQL_CONNECTION_METADATA,
    {
      entityClass: Book,
      fieldOptionsMap,
      filterQuerySchema,
    } satisfies ConnectionMetadata<Book>,
    BookConnection,
  );
}

/**
 * Returns entity manager fixture and its query spies.
 * @param entities - Entity classes registered for the operation.
 * @param nullsLowest - Whether the database sorts nulls before non-null values.
 * @returns Entity manager fixture and its query spies.
 */
function createEntityManager(entities: object[] = [], nullsLowest = false) {
  const find = vi.fn().mockResolvedValue(entities);
  const createQueryBuilder = vi.fn();

  return {
    entityManager: {
      createQueryBuilder,
      getMetadata: () => ({
        virtual: false,
        properties: {
          id: { kind: ReferenceKind.SCALAR, runtimeType: "string" },
          createdAt: { kind: ReferenceKind.SCALAR, runtimeType: "Date" },
          updatedAt: { kind: ReferenceKind.SCALAR, runtimeType: "Date" },
          title: {
            kind: ReferenceKind.SCALAR,
            runtimeType: "string",
            nullable: true,
          },
          isbn: { kind: ReferenceKind.SCALAR, runtimeType: "string" },
          searchableTitle: {
            kind: ReferenceKind.SCALAR,
            runtimeType: "string",
          },
        },
      }),
      getPlatform: () => ({ sortsNullsLowest: () => nullsLowest }),
      find,
    } as unknown as SqlEntityManager,
    createQueryBuilder,
    find,
  };
}

const createdAt = "2026-01-01T00:00:00.000Z";
describe("ConnectionQueryBuilder", () => {
  beforeEach(() => {
    setConnectionMetadata();
  });

  it.each([
    {
      direction: OrderDirection.ASC,
      value: null,
      expected: {
        $or: [
          { title: { $ne: null } },
          { $and: [{ title: { $eq: null } }, { id: { $gt: fixtureId(1) } }] },
        ],
      },
    },
    {
      direction: OrderDirection.DESC,
      value: null,
      expected: {
        $and: [{ title: { $eq: null } }, { id: { $lt: fixtureId(1) } }],
      },
    },
    {
      direction: OrderDirection.ASC,
      value: "A",
      expected: {
        $and: [
          { title: { $gte: "A" } },
          {
            $or: [
              { title: { $gt: "A" } },
              {
                $and: [{ title: { $eq: "A" } }, { id: { $gt: fixtureId(1) } }],
              },
            ],
          },
        ],
      },
    },
    {
      direction: OrderDirection.DESC,
      value: "A",
      expected: {
        $or: [
          { title: { $lt: "A" } },
          { $and: [{ title: { $eq: "A" } }, { id: { $lt: fixtureId(1) } }] },
          { title: { $eq: null } },
        ],
      },
    },
  ])(
    "respects nulls-lowest platforms for $direction at $value",
    async ({ direction, value, expected }) => {
      const { entityManager, find } = createEntityManager([], true);
      await new ConnectionQueryBuilder(
        entityManager,
        BookConnection as unknown as ConnectionClass<Book>,
        {
          first: 2,
          after: encodeCursor({ id: fixtureId(1), value }),
          orderBy: { field: "title", direction },
        },
      ).query();
      expect(find).toHaveBeenCalledWith(Book, expected, expect.any(Object));
    },
  );

  it.each([
    { first: 2, query: null },
    { first: 2, orderBy: null },
    {
      first: 2,
      last: null,
      after: null,
      before: null,
      filter: null,
      query: null,
      orderBy: null,
    },
    { last: 2, first: null, query: null, orderBy: null },
  ])("treats nullable arguments as omitted: %j", async (args) => {
    const book = {
      id: fixtureId(1),
      createdAt,
      title: "Book",
      isbn: "isbn",
      searchableTitle: "Book",
    };
    const { entityManager, find } = createEntityManager([book]);
    const result = await new ConnectionQueryBuilder(
      entityManager,
      BookConnection as unknown as ConnectionClass<Book>,
      args,
    ).query();

    expect(result.edges).toEqual([
      { node: book, cursor: encodeCursor({ id: fixtureId(1) }) },
    ]);
    expect(find).toHaveBeenCalledWith(
      Book,
      {},
      {
        limit: 3,
        filters: false,
        populate: false,
        orderBy: ["id"].map((field) => ({
          [field]: args.last === 2 ? QueryOrder.ASC : QueryOrder.DESC,
        })),
      },
    );
  });

  it.each([
    [{ first: 1 }, 2, QueryOrder.DESC],
    [{ last: 1 }, 2, QueryOrder.ASC],
    [{ first: 100 }, 101, QueryOrder.DESC],
    [{ last: 100 }, 101, QueryOrder.ASC],
  ])("accepts boundary page sizes %j", async (args, limit, direction) => {
    const { entityManager, find } = createEntityManager();

    await new ConnectionQueryBuilder(
      entityManager,
      BookConnection as unknown as ConnectionClass<Book>,
      args,
    ).query();

    expect(find).toHaveBeenCalledWith(
      Book,
      {},
      {
        limit,
        filters: false,
        populate: false,
        orderBy: [{ id: direction }],
      },
    );
  });

  it.each([-1, 0, 1.5, 101, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid page sizes %s before database access",
    (size) => {
      const { entityManager, find, createQueryBuilder } = createEntityManager();
      for (const args of [
        { first: size },
        { last: size },
        { first: 1, last: size },
      ]) {
        expect(
          () =>
            new ConnectionQueryBuilder(
              entityManager,
              BookConnection as unknown as ConnectionClass<Book>,
              args,
            ),
        ).toThrow("must be an integer between 1 and 100");
      }
      expect(find).not.toHaveBeenCalled();
      expect(createQueryBuilder).not.toHaveBeenCalled();
    },
  );

  it("maps query string fulltext searches to a configured fulltext field path", async () => {
    const { entityManager, find } = createEntityManager();

    await new ConnectionQueryBuilder(
      entityManager,
      BookConnection as unknown as ConnectionClass<Book>,
      { first: 10, query: "title:search" },
    ).query();

    expect(find).toHaveBeenNthCalledWith(
      1,
      Book,
      { searchableTitle: { $fulltext: "search" } },
      expect.objectContaining({ limit: 11 }),
    );
    expect(find).toHaveBeenCalledTimes(1);
  });

  it.each([
    { query: "title:你好世界" },
    { query: 'title:"你好世界 HELLO!"' },
    { query: "你好世界" },
  ])(
    "automatically tokenizes full-text query syntax: $query",
    async ({ query }) => {
      const { entityManager, find } = createEntityManager();
      await new ConnectionQueryBuilder(
        entityManager,
        BookConnection as unknown as ConnectionClass<Book>,
        { first: 10, query },
      ).query();
      const operand = query.includes("HELLO") ? "你好 世界 hello" : "你好 世界";
      const expected = { searchableTitle: { $fulltext: operand } };
      expect(find).toHaveBeenCalledWith(Book, expected, expect.any(Object));
    },
  );

  it("passes programmatic filters and option constraints unchanged to records and counts", async () => {
    const { entityManager, find } = createEntityManager();
    const filter = { searchableTitle: { $fulltext: "你好世界" } };
    const where = { $or: [{ searchableTitle: { $fulltext: "HELLO!" } }] };
    await new ConnectionQueryBuilder(
      entityManager,
      BookConnection as unknown as ConnectionClass<Book>,
      { first: 10, filter },
      { where },
    ).query();
    const expected = {
      $and: [where, filter],
    };
    expect(find).toHaveBeenCalledWith(Book, expected, expect.any(Object));
    expect(filter.searchableTitle.$fulltext).toBe("你好世界");
    expect(where.$or[0].searchableTitle.$fulltext).toBe("HELLO!");
    expect(find.mock.calls[0]?.[1].$and[0]).toBe(where);
    expect(find.mock.calls[0]?.[1].$and[1]).toBe(filter);
  });

  it("keeps query string searches on fields without fulltext enabled", async () => {
    const fieldOptionsMap = createFieldOptionsMap();
    const isbnField = {
      field: "isbn",
      type: "string",
      filterable: true,
    } satisfies FieldOptions<Book, "string", "isbn">;
    fieldOptionsMap.set("isbn", isbnField);
    setConnectionMetadata(fieldOptionsMap);
    const { entityManager, find } = createEntityManager();

    await new ConnectionQueryBuilder(
      entityManager,
      BookConnection as unknown as ConnectionClass<Book>,
      { first: 10, query: "isbn:978" },
    ).query();

    expect(find).toHaveBeenNthCalledWith(
      1,
      Book,
      { isbn: "978" },
      expect.objectContaining({ limit: 11 }),
    );
  });

  it("loads an unrestricted page with one query when no filters are present", async () => {
    const rows = [
      {
        id: fixtureId(1),
        createdAt,
        title: "A",
        isbn: "1",
        searchableTitle: "A",
      },
      {
        id: fixtureId(2),
        createdAt,
        title: "B",
        isbn: "2",
        searchableTitle: "B",
      },
    ];
    const { createQueryBuilder, entityManager, find } =
      createEntityManager(rows);

    const result = await new ConnectionQueryBuilder(
      entityManager,
      BookConnection as unknown as ConnectionClass<Book>,
      { first: 2, query: "   " },
    ).query();

    expect(find).toHaveBeenNthCalledWith(
      1,
      Book,
      {},
      expect.objectContaining({
        limit: 3,
        orderBy: [{ id: QueryOrder.DESC }],
      }),
    );
    expect(find).toHaveBeenCalledTimes(1);
    expect(createQueryBuilder).not.toHaveBeenCalled();
    expect(result).toEqual({
      edges: expect.arrayContaining([
        expect.objectContaining({ node: rows[0] }),
        expect.objectContaining({ node: rows[1] }),
      ]),
      pageInfo: {
        hasNextPage: false,
        hasPreviousPage: false,
        startCursor: expect.any(String),
        endCursor: expect.any(String),
      },
    });
  });

  it("applies forward cursor filters for ordered queries", async () => {
    const rows = [
      {
        id: fixtureId(2),
        createdAt,
        title: "B",
        isbn: "2",
        searchableTitle: "B",
      },
      {
        id: fixtureId(3),
        createdAt,
        title: "C",
        isbn: "3",
        searchableTitle: "C",
      },
      {
        id: fixtureId(4),
        createdAt,
        title: "D",
        isbn: "4",
        searchableTitle: "D",
      },
    ];
    const { entityManager, find } = createEntityManager(rows);
    const after = encodeCursor({ id: fixtureId(1), value: "A" });

    const result = await new ConnectionQueryBuilder(
      entityManager,
      BookConnection as unknown as ConnectionClass<Book>,
      {
        first: 2,
        after,
        orderBy: {
          field: "title" as never,
          direction: OrderDirection.ASC,
        },
      },
    ).query();

    expect(find).toHaveBeenNthCalledWith(
      1,
      Book,
      {
        $or: [
          { title: { $gt: "A" } },
          {
            $and: [{ title: { $eq: "A" } }, { id: { $gt: fixtureId(1) } }],
          },
          { title: { $eq: null } },
        ],
      },
      expect.objectContaining({
        limit: 3,
        orderBy: [{ title: QueryOrder.ASC }, { id: QueryOrder.ASC }],
      }),
    );
    expect(result.edges).toHaveLength(2);
    expect(result.pageInfo.hasNextPage).toBe(true);
    expect(result.pageInfo.hasPreviousPage).toBe(true);
    expect(
      decodeCursor(result.edges[0].cursor, { field: "title", type: "string" })
        .value,
    ).toBe("B");
  });

  it("uses descending ID tie-break filters for forward descending queries", async () => {
    const { entityManager, find } = createEntityManager();
    const after = encodeCursor({ id: fixtureId(10), value: "A" });

    await new ConnectionQueryBuilder(
      entityManager,
      BookConnection as unknown as ConnectionClass<Book>,
      {
        first: 2,
        after,
        orderBy: {
          field: "title" as never,
          direction: OrderDirection.DESC,
        },
      },
    ).query();

    expect(find).toHaveBeenNthCalledWith(
      1,
      Book,
      {
        $and: [
          { title: { $lte: "A" } },
          {
            $or: [
              { title: { $lt: "A" } },
              {
                $and: [{ title: { $eq: "A" } }, { id: { $lt: fixtureId(10) } }],
              },
            ],
          },
        ],
      },
      expect.objectContaining({
        limit: 3,
        orderBy: [{ title: QueryOrder.DESC }, { id: QueryOrder.DESC }],
      }),
    );
  });

  it("applies backward cursor filters and reverses returned entities", async () => {
    const rows = [
      {
        id: fixtureId(4),
        createdAt,
        title: "D",
        isbn: "4",
        searchableTitle: "D",
      },
      {
        id: fixtureId(3),
        createdAt,
        title: "C",
        isbn: "3",
        searchableTitle: "C",
      },
      {
        id: fixtureId(2),
        createdAt,
        title: "B",
        isbn: "2",
        searchableTitle: "B",
      },
    ];
    const { entityManager, find } = createEntityManager(rows);
    const before = encodeCursor({ id: fixtureId(5), value: "E" });

    const result = await new ConnectionQueryBuilder(
      entityManager,
      BookConnection as unknown as ConnectionClass<Book>,
      {
        last: 2,
        before,
        orderBy: {
          field: "title" as never,
          direction: OrderDirection.ASC,
        },
      },
    ).query();

    expect(find).toHaveBeenNthCalledWith(
      1,
      Book,
      {
        $and: [
          { title: { $lte: "E" } },
          {
            $or: [
              { title: { $lt: "E" } },
              {
                $and: [{ title: { $eq: "E" } }, { id: { $lt: fixtureId(5) } }],
              },
            ],
          },
        ],
      },
      expect.objectContaining({
        limit: 3,
        orderBy: [{ title: QueryOrder.DESC }, { id: QueryOrder.DESC }],
      }),
    );
    expect(result.edges.map((edge) => edge.node.id)).toEqual(
      [3, 4].map(fixtureId),
    );
    expect(result.pageInfo.hasNextPage).toBe(true);
    expect(result.pageInfo.hasPreviousPage).toBe(true);
  });

  it("uses ascending ID tie-break filters for backward descending queries", async () => {
    const { entityManager, find } = createEntityManager();
    const before = encodeCursor({ id: fixtureId(10), value: "A" });

    await new ConnectionQueryBuilder(
      entityManager,
      BookConnection as unknown as ConnectionClass<Book>,
      {
        last: 2,
        before,
        orderBy: {
          field: "title" as never,
          direction: OrderDirection.DESC,
        },
      },
    ).query();

    expect(find).toHaveBeenNthCalledWith(
      1,
      Book,
      {
        $or: [
          { title: { $gt: "A" } },
          {
            $and: [{ title: { $eq: "A" } }, { id: { $gt: fixtureId(10) } }],
          },
          { title: { $eq: null } },
        ],
      },
      expect.objectContaining({
        limit: 3,
        orderBy: [{ title: QueryOrder.ASC }, { id: QueryOrder.ASC }],
      }),
    );
  });

  it.each([
    [{}, "Provide exactly one of first or last"],
    [{ first: null, last: null }, "Provide exactly one of first or last"],
    [{ first: 1, last: 1 }, "Provide exactly one of first or last"],
    [{ after: "cursor" }, "Provide exactly one of first or last"],
    [{ before: "cursor" }, "Provide exactly one of first or last"],
    [
      { first: 1, before: "cursor" },
      "Use after with first and before with last",
    ],
    [{ last: 1, after: "cursor" }, "Use after with first and before with last"],
  ])("rejects invalid pagination arguments %o", (args, message) => {
    const { entityManager, find } = createEntityManager();

    expect(
      () =>
        new ConnectionQueryBuilder(
          entityManager,
          BookConnection as unknown as ConnectionClass<Book>,
          args,
        ),
    ).toThrow(message);
    expect(find).not.toHaveBeenCalled();
  });

  it("requires connection metadata", () => {
    class MissingMetadataConnection {}

    expect(
      () =>
        new ConnectionQueryBuilder(
          createEntityManager().entityManager,
          MissingMetadataConnection as unknown as ConnectionClass<Book>,
          { first: 1 },
        ),
    ).toThrow("Connection metadata not found");
  });
});
