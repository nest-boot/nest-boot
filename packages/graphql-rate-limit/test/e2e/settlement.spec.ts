import {
  Args,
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
import { Test } from "@nestjs/testing";
import * as fc from "fast-check";
import request from "supertest";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";
import { sseEvents } from "../sse-events.fixture.js";

const write = vi.fn(() => 1);
const cost = vi.fn(() => 5);
const rows = vi.fn(() => [new Summary()]);
const page = { cost: 0, listSize: { slicingArguments: ["n"], assumedSize: 5 } };

@ObjectType({ cost: 1 })
class Summary {
  @Field(() => Int, { cost: 3 })
  units = 1;

  @Field(() => Int)
  count = 1;

  @Field(() => Int, { nullable: true })
  total = Number.NaN;
}

@Resolver()
class Operations {
  @Query(() => Summary, { cost })
  summary() {
    return new Summary();
  }

  @Mutation(() => Summary, { cost })
  saveSummary() {
    return new Summary();
  }

  @Subscription(() => Summary, { cost })
  async *summaries() {
    yield { summaries: new Summary() };
  }

  @Query(() => [Summary], page)
  value(@Args("n", { type: () => Int, nullable: true }) _n?: number) {
    return rows();
  }

  @Mutation(() => [Summary], page)
  save(@Args("n", { type: () => Int, nullable: true }) _n?: number) {
    write();
    return rows();
  }

  @Subscription(() => [Summary], page)
  async *changes(@Args("n", { type: () => Int, nullable: true }) _n?: number) {
    yield { changes: rows() };
    yield { changes: rows() };
  }
}

const start = async (getId = () => "client", maximumAvailable?: number) => {
  const driver = new MemoryGraphQLRateLimitDriver();
  const apply = driver.adjust.bind(driver);
  const adjust = vi.spyOn(driver, "adjust");
  const error = vi
    .spyOn(Logger.prototype, "error")
    .mockImplementation(() => undefined);
  const warn = vi
    .spyOn(Logger.prototype, "warn")
    .mockImplementation(() => undefined);
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        debug: false,
      }),
      GraphQLRateLimitModule.forRoot({ driver, getId, maximumAvailable }),
    ],
    providers: [Operations],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  await app.init();
  const http = request(app.getHttpServer());
  return { app, adjust, apply, error, warn, http };
};

beforeEach(() => {
  write.mockClear();
  cost.mockReset();
  rows.mockReset();
});

it.each([
  ["fractional resolver costs", "saveSummary"],
  ["negative list sizes", "save(n: -1)"],
])("rejects %s before reserving or writing", async (_, field) => {
  const { app, http, adjust } = await start();
  cost.mockReturnValue(0.5);
  try {
    const response = await http
      .post("/graphql")
      .send({
        query: `mutation { save { count } invalid: ${field} { count } }`,
      })
      .expect(400);
    expect(response.body).toMatchObject({
      errors: [{ extensions: { code: "BAD_USER_INPUT" } }],
    });
    expect(adjust).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

it("charges the resolver and its children once per alias during both phases", async () => {
  const { app, http } = await start();
  try {
    const response = await http.post("/graphql").send({
      query:
        "{ small: summary { units } large: summary { a: units b: units } }",
    });
    expect(response.body).toMatchObject({
      extensions: { cost: { requestedQueryCost: 19, actualQueryCost: 19 } },
    });
  } finally {
    await app.close();
  }
});

it.each([
  { operation: "query", field: "value", reserved: 2 },
  { operation: "mutation", field: "save", reserved: 12 },
  { operation: "subscription", field: "changes", reserved: 2 },
])(
  "keeps the original debit and balance for an underestimated $operation",
  async ({ operation, field, reserved }) => {
    const { app, http, adjust, warn } = await start(undefined, 20);
    rows.mockReturnValueOnce([new Summary(), new Summary(), new Summary()]);
    try {
      const stream = operation === "subscription";
      const response = await http
        .post("/graphql")
        .set("Accept", stream ? "text/event-stream" : "application/json")
        .send({ query: `${operation} { result: ${field}(n:2) { count } }` });
      const results: unknown[] = stream
        ? sseEvents(response.text)
        : [response.body];

      expect(adjust.mock.calls.map(([input]) => input.points)).toEqual(
        stream ? [-2, -2, 1] : [-reserved],
      );
      expect(results[0]).toMatchObject({
        data: { result: [{ count: 1 }, { count: 1 }, { count: 1 }] },
        extensions: {
          cost: {
            requestedQueryCost: reserved,
            actualQueryCost: reserved,
            throttleStatus: {
              blocked: false,
              currentlyAvailable: 20 - reserved,
            },
          },
        },
      });
      expect(warn).toHaveBeenCalledOnce();
      if (stream) {
        expect(results[1]).toMatchObject({
          data: { result: [{ count: 1 }] },
          extensions: { cost: { requestedQueryCost: 2, actualQueryCost: 1 } },
        });
      }
    } finally {
      await app.close();
    }
  },
);

it.each([
  { operation: "query", field: "summary", points: 5 },
  { operation: "mutation", field: "saveSummary", points: 15 },
  { operation: "subscription", field: "summaries", points: 5 },
])(
  "keeps the full reservation on a partial $operation serialization failure",
  async ({ operation, field, points }) => {
    const { app, http, adjust } = await start();
    try {
      const stream = operation === "subscription";
      const response = await http
        .post("/graphql")
        .set("Accept", stream ? "text/event-stream" : "application/json")
        .send({ query: `${operation} { result: ${field} { count total } }` });
      const results: unknown[] = stream
        ? sseEvents(response.text)
        : [response.body];
      expect(results).toMatchObject([
        {
          data: { result: { count: 1, total: null } },
          errors: [
            {
              path: ["result", "total"],
              message: "Internal server error",
              extensions: { code: "INTERNAL_SERVER_ERROR" },
            },
          ],
          extensions: {
            cost: { requestedQueryCost: points, actualQueryCost: points },
          },
        },
      ]);
      expect(adjust.mock.calls.map(([input]) => input.points)).toEqual([
        -points,
      ]);
    } finally {
      await app.close();
    }
  },
);

it("keeps a completed mutation and the stream alive when a refund fails", async () => {
  const { app, apply, adjust, http, error } = await start();
  let failures = 2;
  adjust.mockImplementation(async (input) => {
    if (input.points > 0 && failures > 0) {
      failures--;
      throw new Error("refund unavailable");
    }
    return await apply(input);
  });
  try {
    const response = await http
      .post("/graphql")
      .send({ query: "mutation { save { count } }" });
    expect(write).toHaveBeenCalledOnce();
    expect.soft(response.status).toBe(200);
    expect.soft(response.body).toMatchObject({
      data: { save: [{ count: 1 }] },
      extensions: { cost: { requestedQueryCost: 15, actualQueryCost: 15 } },
    });
    const events = await http
      .post("/graphql")
      .set("Accept", "text/event-stream")
      .send({ query: "subscription { changes { count } }" });
    expect.soft(sseEvents(events.text)).toMatchObject([
      {
        data: { changes: [{ count: 1 }] },
        extensions: { cost: { actualQueryCost: 5 } },
      },
      {
        data: { changes: [{ count: 1 }] },
        extensions: { cost: { actualQueryCost: 1 } },
      },
    ]);
    expect(adjust.mock.calls.map(([input]) => input.points)).toEqual([
      -15, 4, -5, 4, -5, 4,
    ]);
    expect(error).toHaveBeenCalledTimes(2);
  } finally {
    await app.close();
  }
});

it.each(["cost", "getId"])(
  "hides internal %s failures before execution",
  async (stage) => {
    const fail = () => {
      throw new Error("private pricing details");
    };
    const { app, http, adjust } = await start(
      stage === "getId" ? fail : undefined,
    );
    if (stage === "cost") {
      cost.mockImplementationOnce(fail).mockImplementationOnce(fail);
    }
    try {
      const response = await http
        .post("/graphql")
        .send({ query: "{ summary { count } }" });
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
        .send({ query: "subscription { summaries { count } }" });
      expect.soft(sseEvents(events.text)[0]).toMatchObject({ errors });
      expect(adjust).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  },
);

it("charges at most the reservation and refunds only successful operations", async () => {
  let client = 0;
  const { app, http, adjust, warn } = await start(() => String(++client));
  const points = fc.integer({ min: 0, max: 100 });
  try {
    await fc.assert(
      fc.property(
        points,
        points,
        fc.boolean(),
        async (reserved, measured, failed) => {
          adjust.mockClear();
          warn.mockClear();
          rows.mockReturnValueOnce(
            Array.from({ length: measured }, () => new Summary()),
          );
          const query = `{ value(n:${reserved}) { count } ${failed ? "summary { total }" : ""} }`;
          cost.mockReturnValue(0);
          const response = await http
            .post("/graphql")
            .send({ query })
            .expect(200);
          const charged = failed ? reserved : Math.min(reserved, measured);
          expect(response.body).toMatchObject({
            extensions: {
              cost: { requestedQueryCost: reserved, actualQueryCost: charged },
            },
          });
          expect(adjust.mock.calls.map(([input]) => input.points)).toEqual(
            charged < reserved ? [-reserved, reserved - charged] : [-reserved],
          );
          expect(warn).toHaveBeenCalledTimes(
            !failed && measured > reserved ? 1 : 0,
          );
        },
      ),
      {
        examples: [
          [0, 1, false],
          [5, 5, false],
          [9, 0, false],
          [9, 0, true],
        ],
      },
    );
  } finally {
    await app.close();
  }
});

it("shares one balance across queries, mutations and independently settled events", async () => {
  let client = 0;
  const limit = 16;
  const { app, http, adjust } = await start(() => String(client), limit);
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now());
  const command = (
    query: string,
    reserve: number,
    charge: number,
    events = 1,
  ) =>
    fc.constant({
      check: () => true,
      toString: () => query,
      async run(model: { balance: number }, real: typeof http) {
        adjust.mockClear();
        const stream = events > 1;
        const response = await real
          .post("/graphql")
          .set("Accept", stream ? "text/event-stream" : "application/json")
          .send({ query });
        const results: unknown[] = stream
          ? sseEvents(response.text)
          : [response.body];
        expect(results).toHaveLength(events);
        const adjustments: number[] = [];
        for (const result of results) {
          adjustments.push(-reserve);
          if (model.balance < reserve) {
            expect(result).toMatchObject({
              errors: [{ extensions: { code: "TOO_MANY_REQUESTS" } }],
            });
            continue;
          }
          model.balance -= charge;
          if (charge < reserve) {
            adjustments.push(reserve - charge);
          }
          expect(result).toMatchObject({
            extensions: {
              cost: {
                actualQueryCost: charge,
                throttleStatus: { currentlyAvailable: model.balance },
              },
            },
          });
        }
        expect(adjust.mock.calls.map(([input]) => input.points)).toEqual(
          adjustments,
        );
      },
    });
  try {
    const sequences = fc.commands(
      [
        command("{ value { count } }", 5, 1),
        command("{ summary { total } }", 5, 5),
        command("mutation { save { count } }", 15, 11),
        command("subscription { changes { count } }", 5, 1, 2),
      ],
      { maxCommands: 8 },
    );
    await fc.assert(
      fc.property(sequences, async (commands) => {
        client++;
        await fc.asyncModelRun(
          () => ({ model: { balance: limit }, real: http }),
          commands,
        );
      }),
      { numRuns: 30 },
    );
  } finally {
    clock.mockRestore();
    await app.close();
  }
});
