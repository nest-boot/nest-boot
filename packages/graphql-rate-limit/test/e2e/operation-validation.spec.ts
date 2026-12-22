import type { INestApplication } from "@nestjs/common";
import request from "supertest";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";
import { createApp, createSkillResolver } from "../rate-limit-app.fixture.js";

describe("Yoga validation with rate limiting", () => {
  let baselineApp: INestApplication | undefined;
  let rateLimitedApp: INestApplication | undefined;
  const driver = new MemoryGraphQLRateLimitDriver();
  const createSkillMutation = /* GraphQL */ `
    mutation CreateSkill($input: CreateSkillInput!) {
      createSkill(input: $input)
    }
  `;
  const createDetailedSkillMutation = /* GraphQL */ `
    mutation CreateDetailedSkill($input: CreateDetailedSkillInput!) {
      createDetailedSkill(input: $input)
    }
  `;

  beforeAll(async () => {
    baselineApp = await createApp();
    try {
      rateLimitedApp = await createApp(
        GraphQLRateLimitModule.forRoot({
          driver,
          maxCost: 10,
          defaultCost: 10,
          maximumAvailable: 10,
          restoreRate: 1,
          getId: () => "client",
        }),
      );
    } catch (error) {
      await baselineApp.close();
      baselineApp = undefined;
      throw error;
    }
  });
  afterAll(async () => {
    await Promise.all([baselineApp?.close(), rateLimitedApp?.close()]);
  });
  beforeEach(() => {
    driver.close();
    createSkillResolver.mockClear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { query: createSkillMutation, variables: { input: {} } },
    { query: createDetailedSkillMutation, variables: { input: {} } },
    { query: createSkillMutation, variables: {} },
    { query: createSkillMutation, variables: { input: null } },
    {
      query:
        "query ($first: Int!, $second: Int!) { a: weighted(weight: $first) b: weighted(weight: $second) }",
      variables: {},
    },
    {
      query:
        "mutation Update($include: Boolean!) { updateStatus @include(if: $include) }",
      variables: { include: null },
    },
    { query: "subscription { hello }" },
    { query: "query First { hello } query Second { hello }" },
    { query: "query First { hello }", operationName: "Missing" },
  ])("preserves Yoga errors and skips charging for %j", async (payload) => {
    const adjust = vi.spyOn(driver, "adjust");
    assert(baselineApp);
    assert(rateLimitedApp);
    const baselineHttp = request(baselineApp.getHttpServer());
    const rateLimitedHttp = request(rateLimitedApp.getHttpServer());
    const [baseline, rateLimited] = await Promise.all([
      baselineHttp.post("/graphql").send(payload),
      rateLimitedHttp.post("/graphql").send(payload),
    ]);

    expect(rateLimited.body).toHaveProperty("errors");
    expect(rateLimited.status).toBe(baseline.status);
    expect(rateLimited.body).toEqual(baseline.body);

    expect(createSkillResolver).not.toHaveBeenCalled();
    expect(adjust).not.toHaveBeenCalled();
  });

  it("reports every missing field and leaves the full budget for a valid query", async () => {
    assert(rateLimitedApp);
    const rateLimitedHttp = request(rateLimitedApp.getHttpServer());
    const multiErrorResponse = await rateLimitedHttp
      .post("/graphql")
      .send({ query: createDetailedSkillMutation, variables: { input: {} } })
      .expect(400);
    expect(multiErrorResponse.body).toMatchObject({
      errors: [
        {
          extensions: { code: "BAD_USER_INPUT" },
          message: expect.stringContaining('required field "name"'),
        },
        {
          extensions: { code: "BAD_USER_INPUT" },
          message: expect.stringContaining('required field "owner"'),
        },
      ],
    });

    expect(createSkillResolver).not.toHaveBeenCalled();

    const validResponse = await rateLimitedHttp
      .post("/graphql")
      .send({ query: "{ hello }" })
      .expect(200);
    expect(validResponse.body).toMatchObject({
      data: { hello: "world" },
      extensions: {
        cost: {
          requestedQueryCost: 10,
          actualQueryCost: 10,
        },
      },
    });
  });
});
