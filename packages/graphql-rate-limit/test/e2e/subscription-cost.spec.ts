import {
  Field,
  GraphQLModule,
  Int,
  Mutation,
  ObjectType,
  Query,
  Resolver,
  Subscription,
} from "@nest-boot/graphql";
import { Logger } from "@nestjs/common";
import { type INestApplication, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { GraphQLError } from "graphql";
import request from "supertest";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";
import { sseEvents } from "../sse-events.fixture.js";

const mutate = vi.fn(() => 1);
const refill = vi.fn();
const resolve = vi.fn((value: number) => value);

@ObjectType({ cost: 17 })
class Report {
  @Field(() => String)
  title!: string;
}

const opened = vi.fn();

@Resolver()
class CounterResolver {
  @Query(() => Int)
  count() {
    return 0;
  }

  @Subscription(() => Report)
  async *report() {
    opened();
    yield { report: { title: "Sample" } };
  }

  @Mutation(() => Int)
  increment() {
    return mutate();
  }

  @Subscription(() => Int, {
    filter: (value: number) => value > 0,
    resolve,
  })
  async *changed() {
    yield 0;
    yield 1;
    yield 2;
    yield 3;
    refill();
    yield 4;
  }
}

describe("subscription cost", () => {
  const getId = vi.fn(() => "client");
  const driver = new MemoryGraphQLRateLimitDriver();
  const adjust = vi.spyOn(driver, "adjust");
  let app: INestApplication;
  beforeEach(() => {
    driver.close();
    getId.mockClear();
    adjust.mockClear();
  });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({ autoSchemaFile: true }),
        GraphQLRateLimitModule.forRoot({
          driver,
          getId,
          defaultCost: 5,
          maxCost: 10,
          maximumAvailable: 10,
          restoreRate: 5,
        }),
      ],
      providers: [CounterResolver],
    }).compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });

  it("checks the return type's default cost before opening a subscription", async () => {
    const response = await request(app.getHttpServer())
      .get("/graphql")
      .set("Accept", "text/event-stream")
      .query({ query: "subscription { report { title } }" })
      .expect(429);
    expect(sseEvents(response.text)).toMatchObject([
      { errors: [{ extensions: { code: "TOO_MANY_REQUESTS" } }] },
    ]);
    expect(opened).not.toHaveBeenCalled();
    expect(adjust).not.toHaveBeenCalled();
  });

  it("charges a mutation once when Yoga delivers the result over SSE", async () => {
    const response = await request(app.getHttpServer())
      .post("/graphql")
      .set("Accept", "text/event-stream; charset=utf-8")
      .send({ query: "mutation { increment }" })
      .expect(200);
    expect(sseEvents(response.text)).toMatchObject([
      {
        data: { increment: 1 },
        extensions: { cost: { requestedQueryCost: 10, actualQueryCost: 10 } },
      },
    ]);
    expect(mutate).toHaveBeenCalledOnce();
    expect(adjust).toHaveBeenCalledOnce();
  });

  it("reports independent costs for delivered, throttled and resumed events", async () => {
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    refill.mockImplementationOnce(() => clock.mockReturnValue(now + 1000));
    try {
      const response = await request(app.getHttpServer())
        .post("/graphql")
        .set("Accept", "text/event-stream")
        .send({ query: "subscription { changed }" })
        .expect(200);
      const events = sseEvents(response.text);
      const cost = (currentlyAvailable: number, blocked = false) => ({
        requestedQueryCost: 5,
        actualQueryCost: blocked ? 0 : 5,
        throttleStatus: {
          currentlyAvailable,
          maximumAvailable: 10,
          restoreRate: 5,
          blocked,
        },
      });
      expect(events).toMatchObject([
        { data: { changed: 1 }, extensions: { cost: cost(5) } },
        { data: { changed: 2 }, extensions: { cost: cost(0) } },
        {
          errors: [{ extensions: { code: "TOO_MANY_REQUESTS" } }],
          extensions: { cost: cost(0, true) },
        },
        { data: { changed: 4 }, extensions: { cost: cost(0) } },
      ]);
      expect(getId).toHaveBeenCalledTimes(events.length);
      expect(adjust.mock.calls.map(([input]) => input.points)).toEqual([
        -5, -5, -5, -5,
      ]);
      expect(resolve.mock.calls.map(([value]) => value)).toEqual([1, 2, 4]);
    } finally {
      clock.mockRestore();
    }
  });
});

it("settles each event like an HTTP operation and retains the full debit on errors", async () => {
  @ObjectType({ cost: 1 })
  class Sample {
    @Field(() => Int)
    value!: number;
  }
  const page = { cost: 1, listSize: { assumedSize: 4 } };
  let client = 0;
  const read = (value: number) => {
    client++;
    if (value < 0) {
      throw new Error("failed after starting work");
    }
    return [{ value }];
  };

  @Resolver()
  class SampleResolver {
    @Query(() => [Sample], page)
    sample() {
      return read(1);
    }

    @Mutation(() => [Sample], page)
    updateSample() {
      return read(-1);
    }

    @Subscription(() => [Sample], { ...page, resolve: read })
    async *samples() {
      yield 1;
      yield -1;
      yield 2;
    }
  }

  const driver = new MemoryGraphQLRateLimitDriver();
  const adjust = vi.spyOn(driver, "adjust");
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLRateLimitModule.forRoot({
        driver,
        keyPrefix: "sample",
        getId: () => String(client),
      }),
    ],
    providers: [SampleResolver],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const http = request(app.getHttpServer());
    const query = await http
      .post("/graphql")
      .send({ query: "{ sample { value } }" });
    const mutation = await http
      .post("/graphql")
      .send({ query: "mutation { updateSample { value } }" });
    const events = await http
      .post("/graphql")
      .set("Accept", "text/event-stream")
      .send({ query: "subscription { samples { value } }" });
    const success = {
      extensions: { cost: { requestedQueryCost: 5, actualQueryCost: 2 } },
    };
    const failure = {
      extensions: { cost: { requestedQueryCost: 5, actualQueryCost: 5 } },
    };
    expect(query.body).toMatchObject({
      ...success,
      data: { sample: [{ value: 1 }] },
    });
    expect(mutation.body).toMatchObject({
      extensions: { cost: { requestedQueryCost: 15, actualQueryCost: 15 } },
      errors: [{ path: ["updateSample"] }],
    });
    expect(sseEvents(events.text)).toMatchObject([
      { ...success, data: { samples: [{ value: 1 }] } },
      { ...failure, errors: [{ path: ["samples"] }] },
      { ...success, data: { samples: [{ value: 2 }] } },
    ]);
    expect(adjust.mock.calls.map(([input]) => input.points)).toEqual([
      -5, 3, -15, -5, 3, -5, -5, 3,
    ]);
    // Each read changes the identity for the next operation, never for its own refund.
    expect(adjust.mock.calls.map(([input]) => input.key)).toEqual([
      "sample:0",
      "sample:0",
      "sample:1",
      "sample:2",
      "sample:2",
      "sample:3",
      "sample:4",
      "sample:4",
    ]);
  } finally {
    await app.close();
  }
});

it("keeps application plugins active when resolvers belong to a feature module", async () => {
  @Module({ providers: [CounterResolver] })
  class CounterModule {}
  // A stale option from a JavaScript caller must not hide the rate limit plugin.
  const options = { autoSchemaFile: true as const, include: [CounterModule] };
  const module = await Test.createTestingModule({
    imports: [
      CounterModule,
      GraphQLModule.forRoot(options),
      GraphQLRateLimitModule.forRoot({
        defaultCost: 5,
        maxCost: 1,
      }),
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const http = request(app.getHttpServer());
    await http.post("/graphql").send({ query: "{ count }" }).expect(429);
    const response = await http
      .post("/graphql")
      .set("Accept", "text/event-stream")
      .send({ query: "subscription { changed }" })
      .expect(429);
    expect(sseEvents(response.text)).toMatchObject([
      { errors: [{ extensions: { code: "TOO_MANY_REQUESTS" } }] },
    ]);
  } finally {
    await app.close();
  }
});

it("retains the reservation when actual pricing fails without losing results or poisoning later events", async () => {
  const cost = vi.fn(() => 5);
  @Resolver()
  class PriceResolver {
    @Query(() => Int, { cost })
    async value() {
      return 1;
    }

    @Subscription(() => Int, { cost })
    async *values() {
      yield { values: 2 };
      yield { values: 3 };
    }
  }

  const driver = new MemoryGraphQLRateLimitDriver();
  const adjust = vi.spyOn(driver, "adjust");
  const error = vi
    .spyOn(Logger.prototype, "error")
    .mockImplementation(() => undefined);
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
      }),
      GraphQLRateLimitModule.forRoot({ driver }),
    ],
    providers: [PriceResolver],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const http = request(app.getHttpServer());
    cost.mockReturnValueOnce(5).mockReturnValueOnce(-1);
    const query = await http.post("/graphql").send({ query: "{ value }" });
    cost
      .mockReturnValueOnce(5)
      .mockImplementationOnce(() => {
        throw new Error("pricing failed");
      })
      .mockReturnValueOnce(2);
    const events = await http
      .post("/graphql")
      .set("Accept", "text/event-stream")
      .send({ query: "subscription { values }" });
    expect(query.body).toMatchObject({
      data: { value: 1 },
      extensions: { cost: { actualQueryCost: 5 } },
    });
    expect(sseEvents(events.text)).toMatchObject([
      { data: { values: 2 }, extensions: { cost: { actualQueryCost: 5 } } },
      { data: { values: 3 }, extensions: { cost: { actualQueryCost: 2 } } },
    ]);
    expect(error).toHaveBeenCalledTimes(2);
    expect(adjust.mock.calls.map(([input]) => input.points)).toEqual([
      -5, -5, -5, 3,
    ]);
  } finally {
    await app.close();
  }
});

it("settles queries and events after an application plugin replaces the result", async () => {
  const cost = 5;

  @Resolver()
  class Operations {
    @Query(() => Int, { cost })
    read() {
      return 1;
    }

    @Subscription(() => Int, { cost })
    async *updates() {
      yield { updates: 1 };
      yield { updates: 2 };
    }
  }

  const failure = { data: null, errors: [new GraphQLError("Rejected")] };
  const driver = new MemoryGraphQLRateLimitDriver();
  const adjust = vi.spyOn(driver, "adjust");
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        plugins: [
          {
            onExecute() {
              return {
                onExecuteDone({ setResult }) {
                  setResult(failure);
                },
              };
            },
            onSubscribe() {
              return {
                onSubscribeResult() {
                  return {
                    onNext({ setResult }) {
                      setResult(failure);
                    },
                  };
                },
              };
            },
          },
        ],
      }),
      GraphQLRateLimitModule.forRoot({ driver }),
    ],
    providers: [Operations],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const http = request(app.getHttpServer());
    const query = await http.post("/graphql").send({ query: "{ read }" });
    const events = await http
      .post("/graphql")
      .set("Accept", "text/event-stream")
      .send({ query: "subscription { updates }" });
    const rejected = {
      errors: [{ message: "Rejected" }],
      extensions: { cost: { requestedQueryCost: 5, actualQueryCost: 5 } },
    };
    expect(query.body).toMatchObject(rejected);
    expect.soft(sseEvents(events.text)).toMatchObject([rejected, rejected]);
    expect(adjust.mock.calls.map(([input]) => input.points)).toEqual([
      -5, -5, -5,
    ]);
  } finally {
    await app.close();
  }
});
