import {
  type FieldComplexityEstimatorArgs,
  GraphQLModule,
  Int,
  Mutation,
  Query,
  Resolver,
  Subscription,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";
import { sseEvents } from "../sse-events.fixture.js";

const write = vi.fn(() => 1);
const estimate = vi.fn(({ resolved }: FieldComplexityEstimatorArgs) =>
  resolved ? 1 : 5,
);

@Resolver()
class Operations {
  @Query(() => Int, { complexity: estimate })
  value() {
    return 1;
  }

  @Mutation(() => Int, { complexity: estimate })
  save() {
    return write();
  }

  @Subscription(() => Int, { complexity: estimate })
  async *changes() {
    yield { changes: 1 };
    yield { changes: 2 };
  }
}

const start = async (getId = () => "client") => {
  const driver = new MemoryGraphQLRateLimitDriver();
  const apply = driver.update.bind(driver);
  const update = vi.spyOn(driver, "update");
  const error = vi.fn();
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        debug: false,
        includeStacktraceInErrorResponses: false,
        logger: { error, warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
      }),
      GraphQLRateLimitModule.forRoot({ driver, getId }),
    ],
    providers: [Operations],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  await app.init();
  const http = request(app.getHttpServer());
  return { app, update, apply, error, http };
};

it("keeps a completed mutation and the stream alive when a refund fails", async () => {
  const { app, apply, update, http, error } = await start();
  let failures = 2;
  update.mockImplementation(async (input) => {
    if (input.points < 0 && failures > 0) {
      failures--;
      throw new Error("refund unavailable");
    }
    return await apply(input);
  });
  try {
    const response = await http
      .post("/graphql")
      .send({ query: "mutation { save }" });
    expect(write).toHaveBeenCalledOnce();
    expect.soft(response.status).toBe(200);
    expect.soft(response.body).toMatchObject({
      data: { save: 1 },
      extensions: { cost: { requestedQueryCost: 15, actualQueryCost: 15 } },
    });
    const events = await http
      .post("/graphql")
      .set("Accept", "text/event-stream")
      .send({ query: "subscription { changes }" });
    expect.soft(sseEvents(events.text)).toMatchObject([
      { data: { changes: 1 }, extensions: { cost: { actualQueryCost: 5 } } },
      { data: { changes: 2 }, extensions: { cost: { actualQueryCost: 1 } } },
    ]);
    expect(update.mock.calls.map(([input]) => input.points)).toEqual([
      15, -4, 5, -4, 5, -4,
    ]);
    expect(error).toHaveBeenCalledTimes(2);
  } finally {
    await app.close();
  }
});

it.each(["complexity", "getId"])(
  "hides internal %s failures before execution",
  async (stage) => {
    const fail = () => {
      throw new Error("private pricing details");
    };
    const { app, http, update } = await start(
      stage === "getId" ? fail : undefined,
    );
    if (stage === "complexity") {
      estimate.mockImplementationOnce(fail).mockImplementationOnce(fail);
    }
    try {
      const response = await http.post("/graphql").send({ query: "{ value }" });
      const errors = [
        {
          message: "Internal server error",
          extensions: { code: "INTERNAL_SERVER_ERROR" },
        },
      ];
      expect(response.status).toBe(500);
      expect.soft(response.body).toMatchObject({ errors });
      const events = await http
        .post("/graphql")
        .set("Accept", "text/event-stream")
        .send({ query: "subscription { changes }" });
      expect.soft(sseEvents(events.text)[0]).toMatchObject({ errors });
      expect(update).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  },
);
