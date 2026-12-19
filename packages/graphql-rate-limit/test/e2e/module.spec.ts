import { GraphQLModule, Mutation, Query, Resolver } from "@nest-boot/graphql";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";
import {
  createApp,
  invalidSummaryResolver,
} from "../rate-limit-app.fixture.js";

interface GraphQLResponse {
  data?: { hello: string };
  errors?: { message: string; extensions?: { code?: string } }[];
  extensions?: {
    cost?: {
      requestedQueryCost: number;
      actualQueryCost: number;
    };
  };
}

describe("GraphQLRateLimitModule - e2e", () => {
  const apps: INestApplication[] = [];
  const sharedDriver = new MemoryGraphQLRateLimitDriver();
  let defaultApp: INestApplication;

  beforeAll(async () => {
    defaultApp = await createApp(
      GraphQLRateLimitModule.forRoot({ driver: sharedDriver }),
    );
  });

  beforeEach(() => {
    sharedDriver.close();
  });

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  afterAll(async () => {
    await defaultApp?.close();
  });

  it("applies configured default complexity to a real GraphQL request", async () => {
    const app = await createApp(
      GraphQLRateLimitModule.forRoot({
        maxComplexity: 8,
        defaultComplexity: 7,
        getId: () => "client",
      }),
    );
    apps.push(app);

    const response = await request(app.getHttpServer())
      .post("/graphql")
      .send({ query: "{ hello }" })
      .expect(200);
    const body = response.body as GraphQLResponse;

    expect(body.data).toEqual({ hello: "world" });
    expect(body.extensions?.cost).toMatchObject({
      requestedQueryCost: 7,
      actualQueryCost: 7,
    });
  });

  it.each([
    {
      selection: "an aliased root query field",
      query: "{ type: __typename }",
      cost: 0,
    },
    {
      selection: "root and nested query fields",
      query: "{ __typename hello reportSummaries { type: __typename title } }",
      cost: 10,
    },
    {
      selection: "root and nested mutation fields",
      query:
        "mutation { type: __typename refreshWeightedSummary(weighted: false) { __typename title } }",
      cost: 12,
    },
  ])(
    "excludes __typename from the cost of $selection with a nonzero default",
    async ({ query, cost }) => {
      const app = await createApp(
        GraphQLRateLimitModule.forRoot({
          maxComplexity: 13,
          defaultComplexity: 7,
        }),
      );
      apps.push(app);

      const response = await request(app.getHttpServer())
        .post("/graphql")
        .send({ query })
        .expect(200);
      const body = response.body as GraphQLResponse;
      expect(body.errors).toBeUndefined();
      expect(body.extensions?.cost).toMatchObject({
        requestedQueryCost: cost,
        actualQueryCost: cost,
      });
    },
  );

  it("passes field arguments and results to query and mutation cost callbacks", async () => {
    const response = await request(defaultApp.getHttpServer())
      .post("/graphql")
      .send({
        query: "query ($weight: Int!) { weighted(weight: $weight) }",
        variables: { weight: 7 },
      })
      .expect(200);
    const body = response.body as GraphQLResponse;
    expect(body.errors).toBeUndefined();
    expect(body.extensions?.cost).toMatchObject({
      requestedQueryCost: 7,
      actualQueryCost: 1,
    });

    const mutation = await request(defaultApp.getHttpServer())
      .post("/graphql")
      .send({ query: "mutation { updateWithResolvedCost }" })
      .expect(200);
    const mutationBody = mutation.body as GraphQLResponse;
    expect(mutationBody.errors).toBeUndefined();
    expect(mutationBody.extensions?.cost).toMatchObject({
      requestedQueryCost: 17,
      actualQueryCost: 13,
    });
  });

  it("rejects a negative object cost before executing the resolver", async () => {
    const response = await request(defaultApp.getHttpServer())
      .post("/graphql")
      .send({ query: "{ invalidSummary { title } }" })
      .expect(400);
    expect(response.body).toMatchObject({
      errors: [{ extensions: { code: "BAD_USER_INPUT" } }],
    });
    expect(invalidSummaryResolver).not.toHaveBeenCalled();
  });

  it("rejects negative estimator costs before adding the mutation base", async () => {
    const response = await request(defaultApp.getHttpServer())
      .post("/graphql")
      .send({ query: "mutation { updateWithWeight(weight: -1) }" })
      .expect(400);
    expect(response.body).toMatchObject({
      errors: [{ extensions: { code: "BAD_USER_INPUT" } }],
    });
  });

  it("uses numeric and callback defaults from field complexity metadata", async () => {
    const http = request(defaultApp.getHttpServer());

    for (const [query, requested, actual = requested] of [
      ["{ reportSummary { title } }", 7],
      ["{ reportSummaries { title } }", 3],
      ["{ weightedSummary(weighted: true) { title } }", 7, 5],
      ["{ weightedSummary(weighted: false) { title } }", 3],
      ["mutation { refreshSummary { __typename } }", 15],
      ["mutation { refreshSummary { title } }", 17],
      ["mutation { refreshWeightedSummary(weighted: true) { title } }", 17, 15],
      ["mutation { refreshWeightedSummary(weighted: false) { title } }", 12],
      ["mutation { updateWithWeight(weight: 3) }", 16, 12],
    ] as const) {
      const response = await http.post("/graphql").send({ query }).expect(200);
      const body = response.body as GraphQLResponse;
      expect(body.errors).toBeUndefined();
      expect(body.extensions?.cost).toMatchObject({
        requestedQueryCost: requested,
        actualQueryCost: actual,
      });
    }
  });

  it("applies asynchronously configured maximum complexity", async () => {
    const app = await createApp(
      GraphQLRateLimitModule.forRootAsync({
        useFactory: () =>
          Promise.resolve({
            maxComplexity: 6,
            defaultComplexity: 7,
            getId: () => "client",
          }),
      }),
    );
    apps.push(app);

    const response = await request(app.getHttpServer())
      .post("/graphql")
      .send({ query: "{ hello }" })
      .expect(429);
    const body = response.body as GraphQLResponse;

    expect(body.data).toBeUndefined();
    expect(body.errors?.[0]).toMatchObject({
      message: "Query is too complex: 7. Maximum allowed complexity: 6",
      extensions: { code: "TOO_MANY_REQUESTS" },
    });
  });

  it("accepts the default maximum cost and rejects requests above it", async () => {
    const http = request(defaultApp.getHttpServer());

    const allowed = await http
      .post("/graphql")
      .send({ query: "{ weighted(weight: 1000) }" })
      .expect(200);
    expect(allowed.body).toMatchObject({
      data: { weighted: "1000" },
      extensions: {
        cost: {
          requestedQueryCost: 1000,
          throttleStatus: { maximumAvailable: 2000, restoreRate: 100 },
        },
      },
    });

    const rejected = await http
      .post("/graphql")
      .send({ query: "{ weighted(weight: 1001) }" })
      .expect(429);
    expect((rejected.body as GraphQLResponse).errors?.[0]?.message).toBe(
      "Query is too complex: 1001. Maximum allowed complexity: 1000",
    );
  });

  it("adds the default or configured base cost once per root mutation field", async () => {
    const http = request(defaultApp.getHttpServer());

    for (const [query, expectedCost] of [
      ["mutation { updateStatus }", 10],
      ["mutation { updateRecord { details { message } } }", 12],
      ["mutation { updateWithExplicitCost }", 13],
      ["mutation { updateWithZeroBase }", 3],
      ["mutation { refreshSummaryWithCustomBase { title } }", 11],
      ["mutation { updateStatus updateWithExplicitCost }", 23],
      [
        `mutation Merge($include: Boolean! = false) {
          updateWithExplicitCost
          ...Repeated
          skipped: updateWithExplicitCost @include(if: $include)
        }
        fragment Repeated on Mutation { updateWithExplicitCost }`,
        13,
      ],
      ["mutation { a: updateWithExplicitCost b: updateWithExplicitCost }", 26],
      [
        "mutation { refreshSummary { __typename } refreshSummary { title } }",
        17,
      ],
    ] as const) {
      const response = await http.post("/graphql").send({ query }).expect(200);
      const body = response.body as GraphQLResponse;
      expect(body.errors).toBeUndefined();
      expect(body.extensions?.cost).toMatchObject({
        requestedQueryCost: expectedCost,
        actualQueryCost: expectedCost,
      });
    }
  });

  it("charges a mutation base only at the operation root", async () => {
    @Resolver()
    class NestedMutationResolver {
      @Query(() => Boolean)
      mutationFields() {
        return { update: true };
      }
      @Mutation(() => Boolean)
      update() {
        return true;
      }
    }
    const module = await Test.createTestingModule({
      providers: [NestedMutationResolver],
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          graphiql: false,
          transformSchema(schema) {
            // Exercise the mutation root type as a nested selection of a query.
            const query = schema.getQueryType();
            const mutation = schema.getMutationType();
            if (query && mutation) {
              query.getFields().mutationFields.type = mutation;
            }
            return schema;
          },
        }),
        GraphQLRateLimitModule.forRoot({}),
      ],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    apps.push(app);
    await app.init();

    const http = request(app.getHttpServer());
    for (const [query, cost] of [
      ["{ mutationFields { update } }", 1],
      ["mutation { __typename update }", 10],
    ] as const) {
      const response = await http.post("/graphql").send({ query }).expect(200);
      const body = response.body as GraphQLResponse;
      expect(body.errors).toBeUndefined();
      expect(body.extensions?.cost).toMatchObject({
        requestedQueryCost: cost,
        actualQueryCost: cost,
      });
    }
  });

  it("returns HTTP 429 when the client has insufficient points", async () => {
    const app = await createApp(
      GraphQLRateLimitModule.forRoot({
        defaultComplexity: 15,
        maximumAvailable: 20,
        restoreRate: 1,
        getId: () => "client",
      }),
    );
    apps.push(app);
    const http = request(app.getHttpServer());

    await http.post("/graphql").send({ query: "{ hello }" }).expect(200);
    const response = await http
      .post("/graphql")
      .send({ query: "{ hello }" })
      .expect(429);
    const body = response.body as GraphQLResponse;

    expect(body.data).toBeUndefined();
    expect(body.errors?.[0]).toMatchObject({
      message: "Too Many Requests",
      extensions: { code: "TOO_MANY_REQUESTS" },
    });
  });
});
