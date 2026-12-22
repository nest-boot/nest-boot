import {
  EntityManager,
  EntitySchema,
  MikroORM,
  type Ref,
} from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import {
  Args,
  GraphQLModule,
  GraphQLSchemaHost,
  HideField,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { RequestContext } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import { Test, type TestingModule } from "@nestjs/testing";
import * as fc from "fast-check";
import { graphql } from "graphql";

import {
  type ConnectionArgsInterface,
  ConnectionBuilder,
  type ConnectionBuildResult,
  ConnectionManager,
  type ConnectionResult,
  GraphQLConnectionModule,
  OrderDirection,
} from "../../src/index.js";
import { fixtureId } from "../fixture-id.js";

class Author extends BaseEntity {
  name!: string | null;
}

@ObjectType()
class Book extends BaseEntity {
  @HideField()
  author!: Ref<Author> | null;
}

class IndexedRecord extends BaseEntity {
  scope!: string;
  title!: string;
  lastUsedAt!: Date | null;
}

const AuthorSchema = new EntitySchema({
  class: Author,
  extends: BaseEntity,
  properties: { name: { type: "string", nullable: true } },
});

const BookSchema = new EntitySchema({
  class: Book,
  extends: BaseEntity,
  properties: {
    author: {
      kind: "m:1",
      entity: () => Author,
      ref: true,
      nullable: true,
    },
  },
});

const IndexedRecordSchema = new EntitySchema({
  class: IndexedRecord,
  extends: BaseEntity,
  properties: {
    scope: { type: "string" },
    title: { type: "string" },
    lastUsedAt: { type: "Date", length: 3, nullable: true },
  },
});

let sharedModule: TestingModule | undefined;
let orm: MikroORM<PgliteDriver> | undefined;
let sharedManager: ConnectionManager | undefined;
let sharedPglite: unknown;
beforeAll(async () => {
  const compiled = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        healthCheck: false,
        entities: [AuthorSchema, BookSchema, IndexedRecordSchema],
      }),
      GraphQLConnectionModule,
    ],
  }).compile();
  try {
    await compiled.init();
    const initialized = compiled.get(MikroORM<PgliteDriver>);
    await initialized.schema.create();
    const em = initialized.em.fork();
    await em.insertMany(
      Author,
      ["B", "A", null].map((name, i) => ({ id: fixtureId(i + 1), name })),
    );
    await em.insertMany(
      Book,
      [1, 2, 1, 3, 2, null].map((author, i) => ({
        id: fixtureId(i + 1),
        author: author === null ? null : fixtureId(author),
      })),
    );
    sharedPglite = await (
      initialized.em.getConnection() as unknown as {
        getNativeClient: () => Promise<unknown>;
      }
    ).getNativeClient();
    sharedModule = compiled;
    orm = initialized;
    sharedManager = compiled.get(ConnectionManager);
  } catch (error) {
    await compiled.close();
    throw error;
  }
});

afterAll(async () => {
  await sharedModule?.close();
});

/**
 * Expose one connection per schema, with a fresh identity map for each page.
 * @param definition - Generated GraphQL connection types.
 * @param definition.Connection - Query result type.
 * @param definition.ConnectionArgs - Query arguments.
 * @returns A Nest module ready for initialization.
 */
async function createModule({
  Connection,
  ConnectionArgs,
}: ConnectionBuildResult<Book>) {
  @Resolver()
  class BookResolver {
    constructor(private readonly cm: ConnectionManager) {}

    @Query(() => Connection)
    books(
      @Args({ type: () => ConnectionArgs }) args: ConnectionArgsInterface<Book>,
    ) {
      return this.cm.find(
        Connection,
        args,
        args.first ? { fields: ["id"] } : undefined,
      );
    }
  }

  return await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        driverOptions: { pglite: sharedPglite, destroy: false },
        entities: [AuthorSchema, BookSchema, IndexedRecordSchema],
        healthCheck: false,
      }),
      GraphQLConnectionModule,
      GraphQLModule.forRoot({ autoSchemaFile: true }),
    ],
    providers: [BookResolver],
  }).compile();
}

it("keeps default ID pagination without publishing an empty order enum", async () => {
  const module = await createModule(
    new ConnectionBuilder(Book)
      .addField({ field: "id", type: "string", sortable: false })
      .build(),
  );
  try {
    await module.init();
    const schema = module.get(GraphQLSchemaHost).schema;
    const args = schema
      .getQueryType()
      ?.getFields()
      .books.args.map((arg) => arg.name);
    expect(args).toContain("first");
    expect(args).not.toContain("orderBy");
    expect(schema.getType("BookOrderField")).toBeUndefined();
    let after: string | null = null;
    for (const id of [6, 5]) {
      const result = await RequestContext.run(
        () =>
          graphql({
            schema,
            source:
              "query ($after: String) { books(first: 1, after: $after) { edges { node { id } cursor } } }",
            variableValues: { after },
          }),
        { type: "test", moduleRef: module.get(ModuleRef) },
      );
      expect(result.errors).toBeUndefined();
      const { edges } = result.data?.books as ConnectionResult<Book>;
      expect(edges.map(({ node }) => node.id)).toEqual([fixtureId(id)]);
      after = edges[0].cursor;
    }
  } finally {
    await module.close();
  }
});

it("traverses a Ref sort path exactly once per book, including ties and nulls", async () => {
  const module = await createModule(
    new ConnectionBuilder(Book)
      .addField({
        field: "author_name",
        type: "string",
        replacement: "author.name",
        sortable: true,
      })
      .build(),
  );
  try {
    await module.init();
    const schema = module.get(GraphQLSchemaHost).schema;
    const execute = vi.spyOn(
      module.get(MikroORM).em.getConnection(),
      "execute",
    );
    // A missing author and an author without a name share the same null sort key.
    const ascending = [2, 5, 1, 3, 4, 6].map(fixtureId);
    await fc.assert(
      fc.property(
        fc.constantFrom(OrderDirection.ASC, OrderDirection.DESC),
        fc.boolean(),
        fc.integer({ min: 1, max: 4 }),
        async (direction, backward, size) => {
          const expected =
            direction === OrderDirection.ASC
              ? ascending
              : ascending.toReversed();
          const ids: string[] = [];
          let cursor: string | null = null;
          for (let page = 0; page < Math.ceil(expected.length / size); page++) {
            execute.mockClear();
            const result = await RequestContext.run(
              () =>
                graphql({
                  schema,
                  source: `query ($cursor: String) {
              books(${backward ? "last" : "first"}: ${size}, ${backward ? "before" : "after"}: $cursor,
                orderBy: { field: AUTHOR_NAME, direction: ${direction} }) {
                edges { node { id } }
                pageInfo { startCursor endCursor hasNextPage hasPreviousPage }
              }
            }`,
                  variableValues: { cursor },
                }),
              { type: "test", moduleRef: module.get(ModuleRef) },
            );
            expect(result.errors).toBeUndefined();
            expect(execute).toHaveBeenCalledTimes(1);
            const { edges, pageInfo } = result.data
              ?.books as ConnectionResult<Book>;
            const rows = edges.map(({ node }) => node.id);
            if (backward) {
              ids.unshift(...rows);
            } else {
              ids.push(...rows);
            }
            cursor = backward ? pageInfo.startCursor : pageInfo.endCursor;
            expect(
              backward ? pageInfo.hasPreviousPage : pageInfo.hasNextPage,
            ).toBe(ids.length < expected.length);
          }
          expect(ids).toEqual(expected);
        },
      ),
      {
        numRuns: 16,
        examples: [
          [OrderDirection.ASC, false, 1],
          [OrderDirection.ASC, true, 2],
          [OrderDirection.DESC, false, 2],
          [OrderDirection.DESC, true, 1],
        ],
      },
    );
  } finally {
    vi.restoreAllMocks();
    await module.close();
  }
});

it("paginates createdAt ties across page sizes and directions with an inclusive SQL timestamp bound", async () => {
  assert(orm);
  const em = orm.em.fork();
  const conn = em.getConnection();
  await conn.execute('truncate table "indexed_record"');
  const t1 = new Date("2026-01-01T00:00:01.000Z");
  const t2 = new Date("2026-01-01T00:00:02.000Z");
  const t3 = new Date("2026-01-01T00:00:03.000Z");
  await em.insertMany(IndexedRecord, [
    { id: fixtureId(1), scope: "A", title: "One", createdAt: t1 },
    { id: fixtureId(2), scope: "A", title: "Two", createdAt: t2 },
    { id: fixtureId(3), scope: "A", title: "Three", createdAt: t2 },
    { id: fixtureId(4), scope: "A", title: "Four", createdAt: t2 },
    { id: fixtureId(5), scope: "A", title: "Five", createdAt: t3 },
    { id: fixtureId(6), scope: "A", title: "Six", createdAt: t3 },
    { id: fixtureId(7), scope: "B", title: "Other", createdAt: t2 },
  ]);
  const { Connection } = new ConnectionBuilder(IndexedRecord)
    .addField({
      field: "created_at",
      replacement: "createdAt",
      type: "date",
      sortable: true,
    })
    .build();
  assert(sharedModule && sharedManager);
  const manager = sharedManager;
  const moduleRef = sharedModule.get(ModuleRef);
  const execute = vi.spyOn(conn, "execute");
  const ascendingIds = [1, 2, 3, 4, 5, 6].map(fixtureId);

  try {
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, em);
        for (const direction of [OrderDirection.ASC, OrderDirection.DESC]) {
          const expected =
            direction === OrderDirection.ASC
              ? ascendingIds
              : ascendingIds.toReversed();
          for (const backward of [false, true]) {
            const sqlAscending =
              (direction === OrderDirection.ASC) !== backward;
            const boundPattern = sqlAscending
              ? /"created_at"\s*>=\s*\?/
              : /"created_at"\s*<=\s*\?/;
            for (const pageSize of [1, 2, 3, 4, 6]) {
              const ids: string[] = [];
              let cursor: string | undefined;
              let hasMore = true;
              for (let page = 0; hasMore && page < 10; page++) {
                em.clear();
                execute.mockClear();
                const result = await manager.find(
                  Connection,
                  {
                    ...(backward
                      ? { last: pageSize, before: cursor }
                      : { first: pageSize, after: cursor }),
                    orderBy: { field: "createdAt", direction },
                  },
                  { where: { scope: "A" } },
                );
                expect(execute).toHaveBeenCalledTimes(1);
                const [sql] = execute.mock.calls[0] as [string];
                if (cursor === undefined) {
                  expect(sql).not.toMatch(/"created_at"\s*[<>]=?\s*\?/);
                } else {
                  expect(sql).toMatch(boundPattern);
                }
                expect(result.edges.length).toBeGreaterThan(0);
                expect(result.edges.length).toBeLessThanOrEqual(pageSize);
                for (const edge of result.edges) {
                  expect(
                    JSON.parse(Buffer.from(edge.cursor, "base64").toString()),
                  ).toEqual({
                    id: edge.node.id,
                    value: edge.node.createdAt.toISOString(),
                  });
                }
                expect(result.pageInfo.startCursor).toBe(
                  result.edges[0]?.cursor,
                );
                expect(result.pageInfo.endCursor).toBe(
                  result.edges.at(-1)?.cursor,
                );

                const pageIds = result.edges.map(({ node }) => node.id);
                if (backward) {
                  ids.unshift(...pageIds);
                  expect(result.pageInfo.hasNextPage).toBe(
                    cursor !== undefined,
                  );
                  hasMore = result.pageInfo.hasPreviousPage;
                } else {
                  ids.push(...pageIds);
                  expect(result.pageInfo.hasPreviousPage).toBe(
                    cursor !== undefined,
                  );
                  hasMore = result.pageInfo.hasNextPage;
                }
                expect(hasMore).toBe(ids.length < expected.length);
                cursor =
                  (backward
                    ? result.pageInfo.startCursor
                    : result.pageInfo.endCursor) ?? undefined;
              }
              expect(hasMore).toBe(false);
              expect(ids).toEqual(expected);
            }
          }
        }
      },
      { type: "test", moduleRef },
    );
  } finally {
    vi.restoreAllMocks();
  }
});

it("verifies generalized root-field cursor bounds against PostgreSQL with fast-check across ties and nulls", async () => {
  assert(orm);
  const em = orm.em.fork();
  const { Connection } = new ConnectionBuilder(IndexedRecord)
    .addField({ field: "title", type: "string", sortable: true })
    .addField({
      field: "created_at",
      replacement: "createdAt",
      type: "date",
      sortable: true,
    })
    .addField({
      field: "updated_at",
      replacement: "updatedAt",
      type: "date",
      sortable: true,
    })
    .addField({
      field: "last_used_at",
      replacement: "lastUsedAt",
      type: "date",
      sortable: true,
    })
    .build();
  assert(sharedModule && sharedManager);
  const manager = sharedManager;
  const moduleRef = sharedModule.get(ModuleRef);
  const conn = em.getConnection();
  const execute = vi.spyOn(conn, "execute");
  const timestamps = [
    new Date("2026-01-01T00:00:01.000Z"),
    new Date("2026-01-01T00:00:02.000Z"),
    new Date("2026-01-01T00:00:03.000Z"),
  ];
  const titles = ["Alpha", "Beta", "Gamma"];
  const sortSpecs = [
    { field: "createdAt", column: "created_at", nullable: false },
    { field: "updatedAt", column: "updated_at", nullable: false },
    { field: "title", column: "title", nullable: false },
    { field: "lastUsedAt", column: "last_used_at", nullable: true },
  ] as const;

  try {
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, em);
        await fc.assert(
          fc.property(
            fc.constantFrom(...sortSpecs),
            fc.constantFrom(OrderDirection.ASC, OrderDirection.DESC),
            fc.boolean(),
            fc.integer({ min: 1, max: 4 }),
            fc.array(fc.constantFrom(0, 1, 2, null), {
              minLength: 1,
              maxLength: 7,
            }),
            async (spec, direction, backward, pageSize, slots) => {
              await conn.execute('truncate table "indexed_record"');
              const scopedRows = slots.map((slot, index) => {
                const nonNullSlot = slot ?? index % 3;
                return {
                  id: fixtureId(index + 1),
                  scope: "A",
                  title: titles[nonNullSlot],
                  createdAt: timestamps[nonNullSlot],
                  updatedAt: timestamps[(nonNullSlot + 1) % 3],
                  lastUsedAt: slot === null ? null : timestamps[slot],
                };
              });
              await em.insertMany(IndexedRecord, [
                ...scopedRows,
                {
                  id: fixtureId(99),
                  scope: "B",
                  title: titles[1],
                  createdAt: timestamps[1],
                  updatedAt: timestamps[1],
                  lastUsedAt: null,
                },
              ]);

              const ascending = direction === OrderDirection.ASC;
              const expectedIds = [...scopedRows]
                .sort((a, b) => {
                  const va = a[spec.field];
                  const vb = b[spec.field];
                  const rawA = va instanceof Date ? va.getTime() : va;
                  const rawB = vb instanceof Date ? vb.getTime() : vb;
                  if (rawA !== rawB) {
                    if (rawA === null) {
                      return ascending ? 1 : -1;
                    }
                    if (rawB === null) {
                      return ascending ? -1 : 1;
                    }
                    return (rawA < rawB ? -1 : 1) * (ascending ? 1 : -1);
                  }
                  return (a.id < b.id ? -1 : 1) * (ascending ? 1 : -1);
                })
                .map((row) => row.id);

              const sqlAscending = ascending !== backward;
              const collected: string[] = [];
              let cursor: string | undefined;
              let lastCursorValue: unknown;
              const maxSteps = Math.ceil(expectedIds.length / pageSize) + 1;

              for (let step = 0; step < maxSteps; step++) {
                em.clear();
                execute.mockClear();
                const result = await manager.find(
                  Connection,
                  {
                    ...(backward
                      ? { last: pageSize, before: cursor }
                      : { first: pageSize, after: cursor }),
                    orderBy: { field: spec.field, direction },
                  },
                  { where: { scope: "A" } },
                );
                expect(execute).toHaveBeenCalledTimes(1);
                const [sql] = execute.mock.calls[0] as [string];

                if (cursor !== undefined) {
                  const expectRangeBound =
                    lastCursorValue !== null &&
                    (!spec.nullable || !sqlAscending);
                  const boundRegex = new RegExp(
                    `"${spec.column}"\\s*${sqlAscending ? ">=" : "<="}\\s*\\?`,
                  );
                  if (expectRangeBound) {
                    expect(sql).toMatch(boundRegex);
                    expect(sql).not.toMatch(
                      new RegExp(`"${spec.column}"\\s+is\\s+null`, "i"),
                    );
                  } else if (lastCursorValue !== null) {
                    expect(sql).not.toMatch(boundRegex);
                    expect(sql).toMatch(
                      new RegExp(`"${spec.column}"\\s+is\\s+null`, "i"),
                    );
                  }
                }

                const pageIds = result.edges.map(({ node }) => node.id);
                if (backward) {
                  collected.unshift(...pageIds);
                  expect(result.pageInfo.hasNextPage).toBe(
                    cursor !== undefined,
                  );
                } else {
                  collected.push(...pageIds);
                  expect(result.pageInfo.hasPreviousPage).toBe(
                    cursor !== undefined,
                  );
                }

                const hasMore = backward
                  ? result.pageInfo.hasPreviousPage
                  : result.pageInfo.hasNextPage;
                expect(hasMore).toBe(collected.length < expectedIds.length);
                if (!hasMore) {
                  break;
                }
                const boundaryEdge = backward
                  ? result.edges[0]
                  : result.edges.at(-1);
                cursor = boundaryEdge?.cursor;
                lastCursorValue = boundaryEdge?.node[spec.field] ?? null;
              }

              expect(collected).toEqual(expectedIds);
            },
          ),
          {
            numRuns: 24,
            examples: [
              [sortSpecs[2], OrderDirection.ASC, false, 2, [0, 1, 1, 2]],
              [sortSpecs[1], OrderDirection.DESC, true, 2, [0, 0, 1, 2]],
              [sortSpecs[3], OrderDirection.DESC, false, 2, [null, 2, 1, 1, 0]],
              [
                sortSpecs[3],
                OrderDirection.ASC,
                false,
                2,
                [0, 1, 1, null, null],
              ],
            ],
          },
        );
      },
      { type: "test", moduleRef },
    );
  } finally {
    vi.restoreAllMocks();
  }
});
