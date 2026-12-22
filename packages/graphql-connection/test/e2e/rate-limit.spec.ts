import { EntityManager, EntitySchema, MikroORM } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import {
  Args,
  Field,
  GraphQLModule,
  ID,
  Mutation,
  ObjectType,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import {
  GraphQLRateLimitModule,
  MemoryGraphQLRateLimitDriver,
} from "@nest-boot/graphql-rate-limit";
import { RequestContext } from "@nest-boot/request-context";
import type { DynamicModule, INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import {
  type ConnectionArgsInterface,
  ConnectionBuilder,
  ConnectionManager,
  type ConnectionResult,
  Count,
  type CountArgsInterface,
  GraphQLConnectionModule,
} from "../../src/index.js";
import { fixtureId } from "../fixture-id.js";

@ObjectType()
class CostBook extends BaseEntity {
  @Field(() => ID, { cost: 1 })
  declare id: string;

  @Field(() => String)
  name!: string;
}

const BookSchema = new EntitySchema({
  class: CostBook,
  extends: BaseEntity,
  properties: {
    name: { type: "string" },
  },
});
const { Connection, ConnectionArgs, CountArgs } = new ConnectionBuilder(
  CostBook,
)
  .addField({ field: "name", type: "string", filterable: true })
  .build();

@ObjectType()
class BookPage extends Connection {}

@ObjectType()
class BookOwner {
  @Field(() => Boolean)
  present!: boolean;
}

@Resolver(() => BookOwner)
class BookResolver {
  constructor(private readonly cm: ConnectionManager) {}

  private readonly page = {
    edges: [{}, {}, {}],
    pageInfo: { hasNextPage: false },
  };

  @Mutation(() => Connection)
  snapshot(
    @Args({ type: () => ConnectionArgs })
    _args: ConnectionArgsInterface<CostBook>,
  ) {
    return this.page;
  }

  @Mutation(() => Boolean)
  clearPage() {
    this.page.edges.length = 0;
    return true;
  }

  @Query(() => String)
  status(): string {
    return "ok";
  }

  @Query(() => BookOwner, { nullable: true })
  owner(
    @Args("present", { type: () => Boolean }) present: boolean,
  ): BookOwner | null {
    return present ? { present } : null;
  }

  @Query(() => Connection)
  catalog(
    @Args({ type: () => ConnectionArgs })
    args: ConnectionArgsInterface<CostBook>,
  ): Promise<ConnectionResult<CostBook>> {
    return this.cm.find(Connection, args);
  }

  @Query(() => Connection, { cost: 0 })
  zeroBaseCatalog(
    @Args({ type: () => ConnectionArgs })
    args: ConnectionArgsInterface<CostBook>,
  ): Promise<ConnectionResult<CostBook>> {
    return this.cm.find(Connection, args);
  }

  @Query(() => Count)
  catalogCount(
    @Args({ type: () => CountArgs }) args: CountArgsInterface<CostBook>,
  ): Promise<Count> {
    return this.cm.count(Connection, args);
  }

  @Query(() => Count)
  unfilteredCount(): Promise<Count> {
    return this.cm.count(Connection, {});
  }

  @Query(() => Count, { cost: 0 })
  freeCount(
    @Args({ type: () => CountArgs }) args: CountArgsInterface<CostBook>,
  ): Promise<Count> {
    return this.cm.count(Connection, args);
  }

  @ResolveField(() => Count)
  booksCount(
    @Args({ type: () => CountArgs }) args: CountArgsInterface<CostBook>,
  ): Promise<Count> {
    return this.cm.count(Connection, args);
  }

  @ResolveField(() => BookPage, { nullable: true })
  books(
    @Args({ type: () => ConnectionArgs })
    args: ConnectionArgsInterface<CostBook>,
  ): Promise<ConnectionResult<CostBook>> {
    return this.cm.find(Connection, args);
  }
}

@Resolver(() => BookPage)
class BookPageResolver {
  @ResolveField(() => String, { cost: 4 })
  label() {
    return "books";
  }
}

@Resolver(() => CostBook)
class CostBookResolver {
  constructor(private readonly cm: ConnectionManager) {}

  @ResolveField(() => Connection)
  related(
    @Parent() book: CostBook,
    @Args({ type: () => ConnectionArgs })
    args: ConnectionArgsInterface<CostBook>,
  ) {
    return this.cm.find(Connection, args, { where: { name: book.name } });
  }

  @ResolveField(() => BookOwner)
  owner(): BookOwner {
    return { present: true };
  }
}

describe("Connection cost over GraphQL HTTP", () => {
  let orm: MikroORM<PgliteDriver> | undefined;
  let sharedOrmProxy: MikroORM;
  let app: INestApplication | undefined;

  beforeAll(async () => {
    const initialized = await MikroORM.init({
      driver: PgliteDriver,
      entities: [BookSchema],
      dbName: "memory://",
      driverOptions: { destroy: false },
      allowGlobalContext: true,
      context: () =>
        RequestContext.isActive()
          ? RequestContext.get(EntityManager)
          : undefined,
    });
    await initialized.schema.create();
    await initialized.em.fork().insertMany(CostBook, [
      { id: fixtureId(1), name: "alpha" },
      { id: fixtureId(2), name: "alpha" },
      { id: fixtureId(3), name: "beta" },
    ]);
    orm = initialized;
    sharedOrmProxy = Object.assign(
      Object.create(Object.getPrototypeOf(initialized) as object) as MikroORM,
      initialized,
      { close: () => Promise.resolve() },
    );
  });

  afterEach(async () => {
    try {
      await app?.close();
    } finally {
      app = undefined;
    }
  });

  afterAll(async () => {
    await orm?.close(true);
  });

  it("reserves the requested rows, refunds unused rows, and counts subfields once", async () => {
    const driver = new MemoryGraphQLRateLimitDriver();
    const adjust = vi.spyOn(driver, "adjust");
    const url = await startApp(
      GraphQLRateLimitModule.forRoot({
        driver,
        maxCost: 24,
      }),
    );

    const cases = [
      {
        selection:
          "books(first: 5) { pageInfo { hasNextPage } a: edges { node { id } } b: edges { node { id } } }",
        books: {
          pageInfo: { hasNextPage: false },
          a: expect.any(Array),
          b: expect.any(Array),
        },
        requested: 18,
        actual: 12,
      },
      {
        selection: "books(last: 5) { pageInfo { hasPreviousPage } }",
        books: { pageInfo: { hasPreviousPage: false } },
        requested: 8,
        actual: 6,
      },
      {
        selection: "books(first: 5) { label edges { node { id } } }",
        books: { label: "books", edges: expect.any(Array) },
        requested: 17,
        actual: 13,
      },
      {
        selection: "books(first: 1) { items: edges { cursor } }",
        books: {
          items: [expect.objectContaining({ cursor: expect.any(String) })],
        },
        requested: 4,
        actual: 4,
      },
      {
        selection: "books(first: 20) { edges { cursor } }",
        books: {
          edges: Array.from({ length: 3 }, () => ({
            cursor: expect.any(String),
          })),
        },
        requested: 23,
        actual: 6,
      },
      {
        selection: "books(first: 1) { edges { node { name } } }",
        books: { edges: [{ node: { name: "beta" } }] },
        requested: 4,
        actual: 4,
      },
      {
        selection: "books(last: 2) { edges { node { id } } }",
        books: {
          edges: [
            { node: { id: fixtureId(2) } },
            { node: { id: fixtureId(1) } },
          ],
        },
        requested: 7,
        actual: 7,
      },
      {
        selection: "books(first: 5) { edges { node { owner { present } } } }",
        books: {
          edges: Array.from({ length: 3 }, () => ({
            node: { owner: { present: true } },
          })),
        },
        requested: 13,
        actual: 9,
      },
      {
        selection: "books(first: 1) { pageInfo { hasNextPage } }",
        books: { pageInfo: { hasNextPage: true } },
        requested: 4,
        actual: 4,
      },
    ];

    for (const { selection, books, requested, actual } of cases) {
      adjust.mockClear();
      const response = await query(
        url,
        `{ owner(present: true) { ${selection} } }`,
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        data: { owner: { books } },
        extensions: {
          cost: { requestedQueryCost: requested, actualQueryCost: actual },
        },
      });
      expect(adjust.mock.calls.map(([input]) => input.points)).toEqual(
        requested === actual ? [-requested] : [-requested, requested - actual],
      );
    }

    adjust.mockClear();
    const rejected = await query(
      url,
      "{ owner(present: true) { books(first: 22) { edges { cursor } } } }",
    );
    expect(rejected.status).toBe(429);
    expect(adjust).not.toHaveBeenCalled();
  });

  it("counts rows at resolution even if a later mutation clears the original page", async () => {
    const url = await startApp(GraphQLRateLimitModule.forRoot({}));
    const response = await query(
      url,
      "mutation { snapshot(first: 5) { pageInfo { hasNextPage } } clearPage }",
    );
    expect(await response.json()).toMatchObject({
      data: { snapshot: { pageInfo: { hasNextPage: false } }, clearPage: true },
      extensions: { cost: { requestedQueryCost: 27, actualQueryCost: 25 } },
    });
  });

  it("settles nested pages with different row counts and charges each page once", async () => {
    const url = await startApp(GraphQLRateLimitModule.forRoot({}));
    const response = await query(
      url,
      `{
      catalog(first: 2) {
        edges { node { related(last: 5) { edges { node { id } } } } }
      }
    }`,
    );
    expect(await response.json()).toMatchObject({
      data: {
        catalog: {
          edges: [
            { node: { related: { edges: [{ node: { id: fixtureId(3) } }] } } },
            {
              node: {
                related: {
                  edges: [
                    { node: { id: fixtureId(2) } },
                    { node: { id: fixtureId(1) } },
                  ],
                },
              },
            },
          ],
        },
      },
      extensions: { cost: { requestedQueryCost: 28, actualQueryCost: 14 } },
    });
  });

  it("keeps row charges when the resolver overrides its base cost with zero", async () => {
    const url = await startApp(GraphQLRateLimitModule.forRoot({ maxCost: 52 }));
    const response = await query(
      url,
      "{ catalog(first: 20) { edges { cursor } } zeroBaseCatalog(first: 30) { edges { cursor } } }",
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: {
        catalog: {
          edges: expect.arrayContaining([{ cursor: expect.any(String) }]),
        },
        zeroBaseCatalog: {
          edges: expect.arrayContaining([{ cursor: expect.any(String) }]),
        },
      },
      extensions: { cost: { requestedQueryCost: 52, actualQueryCost: 8 } },
    });
  });

  it("charges a standalone count for its filters once", async () => {
    const url = await startApp(GraphQLRateLimitModule.forRoot({}));
    const cases = [
      ["{ catalogCount { count } }", 10, { count: 3 }],
      ['{ catalogCount(query: "name:alpha") { count } }', 11, { count: 2 }],
      [
        '{ catalogCount(filter: { name: "beta" }) { count } }',
        11,
        { count: 1 },
      ],
      [
        '{ catalogCount(query: "name:alpha", filter: { name: "alpha" }) { count precision } }',
        13,
        { count: 2, precision: "EXACT" },
      ],
    ] as const;

    for (const [document, points, result] of cases) {
      const response = await query(url, document);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        data: { catalogCount: result },
        extensions: {
          cost: { requestedQueryCost: points, actualQueryCost: points },
        },
      });
    }
  });

  it("infers costs for nested and unfiltered counts and honors explicit cost", async () => {
    const url = await startApp(GraphQLRateLimitModule.forRoot({}));
    const response = await query(
      url,
      '{ owner(present: true) { booksCount(query: "name:alpha") { count } } freeCount(query: "name:beta") { count } unfilteredCount { count } }',
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: {
        owner: { booksCount: { count: 2 } },
        freeCount: { count: 1 },
        unfilteredCount: { count: 3 },
      },
      extensions: { cost: { requestedQueryCost: 22, actualQueryCost: 22 } },
    });
  });

  it("reports invalid search input on list and count fields", async () => {
    const url = await startApp(GraphQLRateLimitModule.forRoot({}));
    let nested = "name:alpha";
    for (const operator of ["OR", "AND", "OR", "AND", "OR", "AND"]) {
      nested = `(${nested} ${operator} name:beta)`;
    }
    for (const field of [
      'catalog(first: 1, query: "(") { edges { cursor } }',
      'catalogCount(query: "(") { count }',
      'catalogCount(query: "standalone") { count }',
      `catalogCount(query: "${nested}") { count }`,
    ]) {
      const response = await query(url, `{ ${field} }`);
      expect(await response.json()).toMatchObject({
        errors: [{ extensions: { code: "BAD_USER_INPUT" } }],
      });
    }
  });

  it("rejects negative page sizes before execution when rate limiting is enabled", async () => {
    const url = await startApp(GraphQLRateLimitModule.forRoot({}));
    const response = await query(
      url,
      "{ status catalog(first: -1) { pageInfo { hasNextPage } } }",
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      errors: [{ extensions: { code: "BAD_USER_INPUT" } }],
    });
  });

  it.each([false, true])(
    "keeps pagination errors on the executed field with rate limiting=%s",
    async (rateLimited) => {
      const url = await startApp(
        rateLimited ? GraphQLRateLimitModule.forRoot({}) : undefined,
      );

      for (const args of [
        "",
        ...(rateLimited ? [] : ["(first: -1)"]),
        "(first: 0)",
        "(last: 0)",
        "(first: 101)",
        "(last: 101)",
        "(first: 1, last: 1)",
        '(last: 1, after: "cursor")',
        '(first: 1, after: "invalid-cursor")',
      ]) {
        const response = await query(
          url,
          `{
          status
          absent: owner(present: false) { books${args} { pageInfo { hasNextPage } } }
          present: owner(present: true) { books${args} { pageInfo { hasNextPage } } }
        }`,
        );
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({
          data: { status: "ok", absent: null, present: { books: null } },
          errors: [
            {
              path: ["present", "books"],
              extensions: { code: "BAD_USER_INPUT" },
            },
          ],
        });
      }
    },
  );

  /**
   * Starts the test application with the seeded database.
   * @param rateLimit - Optional rate limiter registration.
   * @returns The GraphQL HTTP endpoint.
   */
  async function startApp(rateLimit?: DynamicModule): Promise<string> {
    const imports: (DynamicModule | typeof GraphQLConnectionModule)[] = [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        healthCheck: false,
      }),
      GraphQLConnectionModule,
      GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
    ];
    if (rateLimit) {
      imports.push(rateLimit);
    }
    const moduleRef = await Test.createTestingModule({
      imports,
      providers: [BookResolver, CostBookResolver, BookPageResolver],
    })
      .overrideProvider(MikroORM)
      .useValue(sharedOrmProxy)
      .compile();
    expect(moduleRef.get(ConnectionManager)).toBeInstanceOf(ConnectionManager);
    let createdApp: INestApplication | undefined;
    try {
      createdApp = moduleRef.createNestApplication({ logger: false });
      await createdApp.listen(0, "127.0.0.1");
      app = createdApp;
      return `${await createdApp.getUrl()}/graphql`;
    } catch (error) {
      await (createdApp ?? moduleRef).close();
      throw error;
    }
  }

  /**
   * Sends an operation to the GraphQL endpoint.
   * @param url - The GraphQL HTTP endpoint.
   * @param document - The GraphQL operation.
   * @returns The raw HTTP response.
   */
  function query(url: string, document: string): Promise<Response> {
    return fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: document }),
    });
  }
});
