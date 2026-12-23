import { setImmediate } from "node:timers/promises";

import {
  Collection,
  EntityManager,
  EntitySchema,
  MikroORM,
  raw,
} from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";
import { FullTextType, SqlEntityManager } from "@mikro-orm/sql";
import {
  BaseEntity,
  DatabaseModule,
  onFullTextCreate,
  onFullTextUpdate,
} from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import { Test, type TestingModule } from "@nestjs/testing";

import {
  ConnectionBuilder,
  CountPrecision,
  GraphQLConnectionModule,
  OrderDirection,
} from "../../src/index.js";
import { fixtureId } from "../fixture-id.js";

class Entry extends BaseEntity {
  priority!: number | null;
}

const EntrySchema = new EntitySchema({
  class: Entry,
  extends: BaseEntity,
  properties: {
    priority: { type: "number", nullable: true, lazy: true },
  },
});

class ConnectionBook extends BaseEntity {
  title!: string;
  lastUsedAt!: Date | null;
}

const BookSchema = new EntitySchema({
  class: ConnectionBook,
  extends: BaseEntity,
  properties: {
    title: { type: "string" },
    lastUsedAt: { type: "Date", length: 3, nullable: true },
  },
});

class Edition extends BaseEntity {
  published!: boolean;
}

const EditionSchema = new EntitySchema({
  class: Edition,
  extends: BaseEntity,
  properties: {
    published: { type: "boolean" },
  },
});

class Volume extends BaseEntity {
  edition!: Edition;
}

const VolumeSchema = new EntitySchema({
  class: Volume,
  extends: BaseEntity,
  properties: {
    edition: { kind: "m:1", entity: () => Edition, eager: true },
  },
});

class Shelf extends BaseEntity {
  books = new Collection<ShelfBook>(this);
}

class ShelfBook extends BaseEntity {
  shelf!: Shelf;
}

const ShelfSchema = new EntitySchema({
  class: Shelf,
  extends: BaseEntity,
  properties: {
    books: {
      kind: "1:m",
      entity: () => ShelfBook,
      mappedBy: "shelf",
      eager: true,
      strategy: "joined",
    },
  },
});

const ShelfBookSchema = new EntitySchema({
  class: ShelfBook,
  extends: BaseEntity,
  properties: {
    shelf: { kind: "m:1", entity: () => Shelf },
  },
});

class Publication extends BaseEntity {}
class Novel extends Publication {}
class Magazine extends Publication {}

const PublicationSchema = new EntitySchema({
  class: Publication,
  extends: BaseEntity,
  discriminatorColumn: "kind",
  properties: {},
});

const NovelSchema = new EntitySchema<Novel, Publication>({
  class: Novel,
  extends: Publication,
  discriminatorValue: "novel",
});

const MagazineSchema = new EntitySchema<Magazine, Publication>({
  class: Magazine,
  extends: Publication,
  discriminatorValue: "magazine",
});

class VirtualBook extends BaseEntity {
  title!: string;
}

const VirtualBookSchema = new EntitySchema<VirtualBook, Omit<BaseEntity, "id">>(
  {
    class: VirtualBook,
    extends: BaseEntity,
    expression: "select id, created_at, updated_at, title from connection_book",
    properties: {
      id: { type: "uuid", primary: false },
      title: { type: "string" },
    },
  },
);

class SearchableConnectionBook extends BaseEntity {
  title!: string;
  searchableTitle!: string | null;
}

const SearchableBookSchema = new EntitySchema({
  class: SearchableConnectionBook,
  extends: BaseEntity,
  properties: {
    title: { type: "string" },
    searchableTitle: {
      type: FullTextType,
      nullable: true,
      onCreate: onFullTextCreate("title"),
      onUpdate: onFullTextUpdate("title"),
    },
  },
});

describe("GraphQL connection and official SQL driver integration", () => {
  let sharedModule: TestingModule;
  let sharedOrm: MikroORM<PgliteDriver>;

  const withEm = <T>(
    em: EntityManager,
    run: () => Promise<T>,
    host: TestingModule = sharedModule,
  ): Promise<T> =>
    RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, em);
        return await run();
      },
      { type: "test", moduleRef: host.get(ModuleRef) },
    );

  beforeAll(async () => {
    const compiled = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          entities: [
            EntrySchema,
            BookSchema,
            EditionSchema,
            VolumeSchema,
            ShelfSchema,
            ShelfBookSchema,
            PublicationSchema,
            NovelSchema,
            MagazineSchema,
            VirtualBookSchema,
            SearchableBookSchema,
          ],
          dbName: "memory://",
          healthCheck: false,
        }),
        GraphQLConnectionModule,
      ],
    }).compile();
    try {
      await compiled.init();
      sharedOrm = compiled.get(MikroORM<PgliteDriver>);
      await sharedOrm.schema.create();
      sharedModule = compiled;
    } catch (error) {
      await compiled.close();
      throw error;
    }
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    await sharedOrm.em
      .getConnection()
      .execute('truncate table "connection_book"');
  });

  afterAll(async () => {
    await sharedModule?.close();
  });

  it("pages UUID rows by the complete ordering tuple in both directions", async () => {
    const em = sharedOrm.em.fork();
    const ids = [1, 2, 3, 4, 5].map(
      (n) => `00000000-0000-7000-8000-00000000000${String(n)}`,
    );
    const early = new Date("2026-01-01");
    const late = new Date("2026-01-02");
    await em.insertMany(Entry, [
      { id: ids[0], priority: 2, createdAt: late },
      { id: ids[1], priority: null, createdAt: late },
      { id: ids[2], priority: 2, createdAt: early },
      { id: ids[3], priority: null, createdAt: early },
      { id: ids[4], priority: 2, createdAt: early },
    ]);
    const { Connection } = new ConnectionBuilder(Entry).build();
    await withEm(em, async () => {
      for (const [orderBy, expected, cursorKeys] of [
        [undefined, [4, 3, 2, 1, 0], ["id"]],
        [
          { field: "createdAt", direction: OrderDirection.ASC },
          [2, 3, 4, 0, 1],
          ["id", "value"],
        ],
        [
          { field: "createdAt", direction: OrderDirection.DESC },
          [1, 0, 4, 3, 2],
          ["id", "value"],
        ],
        [
          { field: "priority", direction: OrderDirection.ASC },
          [0, 2, 4, 1, 3],
          ["id", "value"],
        ],
        [
          { field: "priority", direction: OrderDirection.DESC },
          [3, 1, 4, 2, 0],
          ["id", "value"],
        ],
        [
          { field: "id", direction: OrderDirection.ASC },
          [0, 1, 2, 3, 4],
          ["id"],
        ],
      ] as const) {
        for (const backward of [false, true]) {
          let cursor: string | undefined;
          const seen: string[] = [];
          for (let i = 0; i < ids.length; i++) {
            em.clear();
            const result = await Connection.find(
              {
                ...(backward
                  ? { last: 1, before: cursor }
                  : { first: 1, after: cursor }),
                orderBy,
              },
              backward ? undefined : { fields: ["id"] },
            );
            expect(result.edges).toHaveLength(1);
            const [edge] = result.edges;
            if (backward) {
              seen.unshift(edge.node.id);
            } else {
              seen.push(edge.node.id);
            }
            cursor = edge.cursor;
            expect(
              Object.keys(JSON.parse(Buffer.from(cursor, "base64").toString())),
            ).toEqual(cursorKeys);
            expect(
              backward
                ? result.pageInfo.hasPreviousPage
                : result.pageInfo.hasNextPage,
            ).toBe(i < ids.length - 1);
          }
          expect(seen).toEqual(expected.map((index) => ids[index]));
        }
      }
      await expect(
        Connection.find({ first: 1 }, { exclude: ["id"] }),
      ).rejects.toThrow("cannot exclude a pagination sort field");
      const timestampCursor = Buffer.from(
        JSON.stringify({ id: ids[2], value: early }),
      ).toString("base64");
      const resumed = await Connection.find({
        first: 1,
        after: timestampCursor,
        orderBy: { field: "createdAt", direction: OrderDirection.ASC },
      });
      expect(resumed.edges[0].node.id).toBe(ids[3]);

      const legacy = Buffer.from(
        JSON.stringify({ id: ids[0], createdAt: late }),
      ).toString("base64");
      await expect(
        Connection.find({ first: 1, after: legacy }),
      ).rejects.toThrow("Invalid pagination cursor");

      for (const [field, badValue] of [
        ["updatedAt", "not-a-date"],
        ["updatedAt", null],
        ["priority", "not-a-number"],
      ] as const) {
        const invalid = Buffer.from(
          JSON.stringify({ id: ids[0], value: badValue }),
        ).toString("base64");
        await expect(
          Connection.find({
            first: 1,
            after: invalid,
            orderBy: { field, direction: OrderDirection.ASC },
          }),
        ).rejects.toThrow("Invalid pagination cursor");
      }
    });
  });

  it("counts the same matches as a list when an ORM filter reads the query schema", async () => {
    const em = sharedOrm.em.fork({ schema: "public" });
    await em.insertMany(ConnectionBook, [
      { id: fixtureId(1), title: "Standard" },
      { id: fixtureId(2), title: "Annotated" },
      { id: fixtureId(3), title: "Annotated" },
    ]);
    em.addFilter({
      name: "edition",
      entity: ConnectionBook,
      args: false,
      cond: (_args, _type, _em, options) => ({
        title: options?.schema === "public" ? "Standard" : "Annotated",
      }),
    });
    const { Connection } = new ConnectionBuilder(ConnectionBook).build();
    await withEm(em, async () => {
      for (const scope of [{ schema: "public" }, {}]) {
        const page = await Connection.find({ first: 10 }, scope);
        expect(page.edges.map(({ node }) => node.id)).toEqual(
          [1].map(fixtureId),
        );
        await expect(Connection.count({}, scope)).resolves.toEqual({
          count: 1,
          precision: CountPrecision.EXACT,
        });
      }
      await expect(Connection.count({}, { filters: false })).resolves.toEqual({
        count: 3,
        precision: CountPrecision.EXACT,
      });
      const zeroId = { where: fixtureId(0), filters: false } as const;
      await expect(
        Connection.find({ first: 10 }, zeroId),
      ).resolves.toMatchObject({ edges: [] });
      await expect(Connection.count({}, zeroId)).resolves.toEqual({
        count: 0,
        precision: CountPrecision.EXACT,
      });
    });
  });

  it("distinguishes an exact count of 10,000 from a lower bound", async () => {
    const em = sharedOrm.em.fork();
    await em.execute(
      "insert into \"connection_book\" (\"id\", \"title\") select ('00000000-0000-7000-8000-' || lpad(id::text, 12, '0'))::uuid, 'Book' from generate_series(1, 10001) as ids(id)",
    );
    const { Connection } = new ConnectionBuilder(ConnectionBook).build();
    await withEm(em, async () => {
      const execute = vi.spyOn(em.getConnection(), "execute");
      await expect(Connection.count({})).resolves.toEqual({
        count: 10_000,
        precision: CountPrecision.AT_LEAST,
      });
      expect(execute).toHaveBeenCalledTimes(1);
      expect(execute.mock.calls[0].slice(0, 2)).toEqual([
        expect.stringMatching(
          /select count\(\*\).*from \(select .* limit \?\)/i,
        ),
        [10_001],
      ]);
      await expect(
        Connection.count({}, { where: { id: { $lte: fixtureId(10_000) } } }),
      ).resolves.toEqual({ count: 10_000, precision: CountPrecision.EXACT });
      await expect(
        Connection.count({}, { where: { id: { $lt: fixtureId(0) } } }),
      ).resolves.toEqual({ count: 0, precision: CountPrecision.EXACT });
    });
  });

  it("awaits the assertion for each matched entity before returning its count", async () => {
    const em = sharedOrm.em.fork();
    await em.insertMany(ConnectionBook, [
      { id: fixtureId(1), title: "First" },
      { id: fixtureId(2), title: "Second" },
    ]);
    const { Connection } = new ConnectionBuilder(ConnectionBook).build();
    const checked: string[] = [];
    const result = await withEm(em, () =>
      Connection.count(
        {},
        {
          assertMatch: async (book) => {
            await setImmediate();
            checked.push(book.id);
          },
        },
      ),
    );

    expect(result).toEqual({ count: 2, precision: CountPrecision.EXACT });
    expect(checked.sort()).toEqual([1, 2].map(fixtureId));
  });

  it("keeps pages and counts in the same request and transaction with read replicas", async () => {
    const replicaModule = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          entities: [BookSchema],
          dbName: "memory://",
          preferReadReplicas: true,
          healthCheck: false,
        }),
        GraphQLConnectionModule,
      ],
    }).compile();
    try {
      await replicaModule.init();
      const orm = replicaModule.get(MikroORM<PgliteDriver>);
      await orm.schema.create();
      const em = orm.em.fork();
      await em.insertMany(ConnectionBook, [
        { id: fixtureId(1), title: "Book" },
      ]);
      const { Connection } = new ConnectionBuilder(ConnectionBook).build();
      const getConnection = vi.spyOn(em.getDriver(), "getConnection");

      expect(
        await withEm(em, () => Connection.count({}), replicaModule),
      ).toEqual({
        count: 1,
        precision: CountPrecision.EXACT,
      });
      expect(getConnection).toHaveBeenLastCalledWith("read");

      await RequestContext.run(
        async () => {
          const requestEm = RequestContext.getOrThrow(EntityManager);
          const rollback = new Error("rollback");
          await expect(
            requestEm.transactional(async (tx) => {
              await tx.insert(ConnectionBook, {
                id: fixtureId(2),
                title: "Uncommitted",
              });
              expect((await Connection.find({ first: 2 })).edges).toHaveLength(
                2,
              );
              getConnection.mockClear();
              expect(await Connection.count({})).toEqual({
                count: 2,
                precision: CountPrecision.EXACT,
              });
              expect(getConnection).toHaveBeenLastCalledWith("write");
              throw rollback;
            }),
          ).rejects.toBe(rollback);
          expect((await Connection.find({ first: 2 })).edges).toHaveLength(1);
          expect(await Connection.count({})).toMatchObject({ count: 1 });
        },
        { type: "test", moduleRef: replicaModule.get(ModuleRef) },
      );

      const scoped = em.fork({
        session: { variables: { "app.test.count_title": "Book" } },
      });
      await withEm(
        scoped,
        async () => {
          const where = {
            [raw(
              (alias) =>
                `${alias}."title" = current_setting('app.test.count_title', true)`,
            )]: [],
          };
          const page = await Connection.find({ first: 2 }, { where });
          expect(page.edges.map(({ node }) => node.title)).toEqual(["Book"]);
          expect(await Connection.count({}, { where })).toEqual({
            count: 1,
            precision: CountPrecision.EXACT,
          });
        },
        replicaModule,
      );
    } finally {
      await replicaModule.close();
    }
  });

  it("counts the same volumes when MikroORM implicitly filters their editions", async () => {
    const em = sharedOrm.em.fork();
    await em.insertMany(Edition, [
      { id: fixtureId(1), published: true },
      { id: fixtureId(2), published: false },
    ]);
    await em.insertMany(Volume, [
      { id: fixtureId(1), edition: fixtureId(1) },
      { id: fixtureId(2), edition: fixtureId(1) },
      { id: fixtureId(3), edition: fixtureId(2) },
    ]);
    em.addFilter({
      name: "published",
      entity: Edition,
      cond: { published: true },
    });
    const { Connection } = new ConnectionBuilder(Volume).build();
    await withEm(em, async () => {
      const page = await Connection.find({
        first: 1,
        orderBy: { field: "id", direction: OrderDirection.ASC },
      });

      expect(page.edges.map(({ node }) => node.id)).toEqual([1].map(fixtureId));
      expect(page.pageInfo.hasNextPage).toBe(true);
      await expect(Connection.count({})).resolves.toEqual({
        count: 2,
        precision: CountPrecision.EXACT,
      });
      const execute = vi.spyOn(em.getConnection(), "execute");
      await expect(Connection.count({}, { filters: false })).resolves.toEqual({
        count: 3,
        precision: CountPrecision.EXACT,
      });
      expect(execute.mock.calls[0][0]).toMatch(/\bjoin\s+"edition"/i);
    });
  });

  it("counts each root entity once when matching multiple related rows", async () => {
    const em = sharedOrm.em.fork();
    await em.insertMany(Shelf, [{ id: fixtureId(1) }, { id: fixtureId(2) }]);
    await em.execute(
      'insert into "shelf_book" ("id", "shelf_id") select gen_random_uuid(), \'00000000-0000-7000-8000-000000000001\' from generate_series(1, 10001) as ids(id)',
    );
    const { Connection } = new ConnectionBuilder(Shelf).build();
    await withEm(em, async () => {
      const scope = { where: { books: { id: { $gt: fixtureId(0) } } } };

      const page = await Connection.find(
        { first: 10 },
        {
          ...scope,
          populate: false,
        },
      );
      expect(page.edges.map(({ node }) => node.id)).toEqual([1].map(fixtureId));
      const execute = vi.spyOn(em.getConnection(), "execute");
      await expect(Connection.count({}, scope)).resolves.toEqual({
        count: 1,
        precision: CountPrecision.EXACT,
      });
      expect(execute.mock.calls[0][0]).toMatch(/\bselect distinct\b/i);
    });
  });

  it("applies the subtype discriminator inside the bounded count", async () => {
    const em = sharedOrm.em.fork();
    await em.execute(
      'insert into "publication" ("id", "kind") values (?, ?), (?, ?)',
      [fixtureId(1), "novel", fixtureId(2), "magazine"],
    );
    const { Connection } = new ConnectionBuilder(Novel).build();
    await withEm(em, async () => {
      const page = await Connection.find({ first: 10 });
      expect(page.edges.map(({ node }) => node.id)).toEqual([1].map(fixtureId));
      await expect(Connection.count({})).resolves.toEqual({
        count: 1,
        precision: CountPrecision.EXACT,
      });
    });
  });

  it("counts filtered matches from a virtual SQL entity", async () => {
    const em = sharedOrm.em.fork();
    await em.insertMany(ConnectionBook, [
      { id: fixtureId(1), title: "Novel" },
      { id: fixtureId(2), title: "Magazine" },
    ]);
    const { Connection } = new ConnectionBuilder(VirtualBook).build();
    await withEm(em, async () => {
      const scope = { where: { title: "Novel" } };
      const page = await Connection.find({ first: 10 }, scope);
      expect(page.edges.map(({ node }) => node.id)).toEqual([1].map(fixtureId));
      await expect(Connection.count({}, scope)).resolves.toEqual({
        count: 1,
        precision: CountPrecision.EXACT,
      });
    });
  });

  it("uses matching full-text boundaries for query syntax and schema filters while preserving native conditions", async () => {
    const em = sharedOrm.em.fork();
    em.create(SearchableConnectionBook, {
      id: fixtureId(1),
      title: "你好世界 HELLO",
    });
    em.create(SearchableConnectionBook, {
      id: fixtureId(2),
      title: "你好上海 HELLO",
    });
    em.create(SearchableConnectionBook, {
      id: fixtureId(3),
      title: "Goodbye 世界",
    });
    await em.flush();
    const { Connection, Filter } = new ConnectionBuilder(
      SearchableConnectionBook,
    )
      .addField({
        field: "title",
        type: "string",
        filterable: true,
        searchable: true,
        fulltext: "searchableTitle",
      })
      .build();
    await withEm(em, async () => {
      const queried = await Connection.find({
        first: 10,
        query: "你好世界",
      });
      expect(queried.edges.map(({ node }) => node.id)).toEqual(
        [1].map(fixtureId),
      );

      const filtered = await Connection.find({
        first: 10,
        filter: Filter.coerceInputValue({
          title: { $fulltext: "你好世界, HELLO!" },
        }),
      });
      expect(filtered.edges.map(({ node }) => node.id)).toEqual(
        [1].map(fixtureId),
      );

      const constrained = await Connection.find({
        first: 10,
        filter: Filter.coerceInputValue({
          $or: [
            { title: { $fulltext: "你好上海" } },
            { title: { $fulltext: "GOODBYE" } },
          ],
        }),
      });
      expect(constrained.edges.map(({ node }) => node.id).sort()).toEqual(
        [2, 3].map(fixtureId),
      );

      for (const [text, expectedIds] of [
        ["你好世界", []],
        ["你好 世界", [1]],
      ] as const) {
        const native = await Connection.find(
          { first: 10 },
          {
            where: { searchableTitle: { $fulltext: text } },
          },
        );
        expect(native.edges.map(({ node }) => node.id)).toEqual(
          expectedIds.map(fixtureId),
        );
      }

      const search = {
        query: "title:你好世界",
        filter: Filter.coerceInputValue({ title: { $fulltext: "HELLO!" } }),
      };
      const scope = { where: { title: { $eq: "你好世界 HELLO" } } };
      const combined = await Connection.find({ first: 10, ...search }, scope);
      expect(combined.edges.map(({ node }) => node.id)).toEqual(
        [1].map(fixtureId),
      );
      expect(await Connection.count(search, scope)).toEqual({
        count: 1,
        precision: "EXACT",
      });

      for (const query of [undefined, "HELLO!"]) {
        const rawScope = {
          where: {
            $and: [
              { [raw((alias) => `${alias}."id"`)]: { $lte: fixtureId(1) } },
              { title: { $ne: "Unpublished" } },
            ],
          },
        };
        const scoped = await Connection.find({ first: 10, query }, rawScope);
        expect(scoped.edges.map(({ node }) => node.id)).toEqual(
          [1].map(fixtureId),
        );
        expect((await Connection.count({ query }, rawScope)).count).toBe(1);
      }

      const empty = await Connection.find({
        first: 10,
        filter: Filter.coerceInputValue({ title: { $fulltext: "!!!" } }),
      });
      expect(empty.edges).toEqual([]);
    });
  });

  it("paginates millisecond ties and nulls across ASC/DESC and forward/backward cursors", async () => {
    const em = sharedOrm.em.fork();
    await em.insertMany(ConnectionBook, [
      {
        id: fixtureId(1),
        title: "First",
      },
      { id: fixtureId(2), title: "Unused", lastUsedAt: null },
      {
        id: fixtureId(3),
        title: "Same date",
      },
      {
        id: fixtureId(4),
        title: "Later",
        lastUsedAt: new Date("2026-01-02"),
      },
      { id: fixtureId(5), title: "Also unused", lastUsedAt: null },
    ]);
    // Bypass JS Date so PostgreSQL receives the sub-millisecond fraction.
    await em
      .getConnection()
      .execute(
        "update connection_book set last_used_at = '2026-01-01T00:00:00.000123Z' where id in (?, ?)",
        [fixtureId(1), fixtureId(3)],
      );
    const { Connection } = new ConnectionBuilder(ConnectionBook)
      .addField({
        field: "last_used_at",
        replacement: "lastUsedAt",
        type: "date",
        sortable: true,
      })
      .build();
    await withEm(em, async () => {
      for (const direction of [OrderDirection.ASC, OrderDirection.DESC]) {
        for (const backward of [false, true]) {
          const ids: string[] = [];
          let cursor: string | null | undefined;
          let hasMore = true;
          for (let page = 0; hasMore && page < 6; page++) {
            const result = await Connection.find({
              ...(backward
                ? { last: 1, before: cursor }
                : { first: 1, after: cursor }),
              orderBy: { field: "lastUsedAt", direction },
            });
            expect(result.edges).toHaveLength(1);
            const pageIds = result.edges.map(({ node }) => node.id);
            if (backward) {
              ids.unshift(...pageIds);
            } else {
              ids.push(...pageIds);
            }
            cursor = backward
              ? result.pageInfo.startCursor
              : result.pageInfo.endCursor;
            hasMore = backward
              ? result.pageInfo.hasPreviousPage
              : result.pageInfo.hasNextPage;
          }
          expect(hasMore).toBe(false);
          expect(ids).toEqual(
            (direction === OrderDirection.ASC
              ? [1, 3, 4, 2, 5]
              : [5, 2, 4, 3, 1]
            ).map(fixtureId),
          );
        }
      }
    });
  });

  it.each([
    { driver: PostgreSqlDriver, dbName: "connection_manager_di_test" },
    { driver: PgliteDriver, dbName: "memory://" },
  ])(
    "uses the request manager with $driver.name without a SqlEntityManager alias and executes single-select paging",
    async ({ driver, dbName }) => {
      const module = await Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            driver,
            dbName,
            entities: [BookSchema],
            ...(driver === PgliteDriver ? { allowGlobalContext: true } : {}),
          }),
          GraphQLConnectionModule,
        ],
      }).compile();

      try {
        await module.init();

        expect(module.get(EntityManager)).toBe(module.get(MikroORM).em);
        expect(() => module.get(SqlEntityManager)).toThrow();

        if (driver === PgliteDriver) {
          const orm = module.get(MikroORM<PgliteDriver>);
          await orm.schema.create();
          await orm.em.insertMany(ConnectionBook, [
            { id: fixtureId(1), title: "First" },
            { id: fixtureId(2), title: "Second" },
          ]);
          const { Connection } = new ConnectionBuilder(ConnectionBook).build();
          const execute = vi.spyOn(orm.em.getConnection(), "execute");
          const result = await withEm(
            orm.em,
            () =>
              Connection.find({
                first: 1,
                orderBy: { field: "id", direction: OrderDirection.ASC },
              }),
            module,
          );

          expect(result.edges).toHaveLength(1);
          expect(result.edges[0].node).toMatchObject({
            id: fixtureId(1),
            title: "First",
          });
          expect(result.pageInfo.hasNextPage).toBe(true);
          expect(execute).toHaveBeenCalledTimes(1);
          expect(execute.mock.calls[0][0]).not.toMatch(/\bcount\s*\(/i);
        }
      } finally {
        await module.close();
      }
    },
  );
});
