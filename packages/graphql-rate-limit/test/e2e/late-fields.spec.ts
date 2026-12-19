/// <reference lib="es2024.promise" />

import { setImmediate } from "node:timers/promises";

import {
  Field,
  type FieldComplexityEstimatorArgs,
  GraphQLModule,
  Int,
  ObjectType,
  Query,
  Resolver,
  Subscription,
} from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { onTestFinished } from "vitest";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";
import { sseEvents } from "../sse-events.fixture.js";

const start = async (resolver: Type, limit = true) => {
  const driver = new MemoryGraphQLRateLimitDriver();
  const adjust = vi.spyOn(driver, "adjust");
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true, debug: false }),
      ...(limit
        ? [GraphQLRateLimitModule.forRoot({ driver, defaultComplexity: 1 })]
        : []),
    ],
    providers: [resolver],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  onTestFinished(() => app.close());
  await app.init();
  return { adjust, http: request(app.getHttpServer()) };
};

it.each([true, false])(
  "skips late child resolution and pricing after a failed query (limit=%s)",
  async (limit) => {
    const started = Promise.withResolvers<undefined>();
    const child = vi.fn(() => 1);

    @ObjectType()
    class Result {
      @Field(() => Int)
      get value() {
        return child();
      }
    }

    const slow = Promise.withResolvers<Result>();
    const actual = vi.fn(() => 1);
    const complexity = ({ resolved }: FieldComplexityEstimatorArgs) =>
      resolved ? actual() : 2;

    @Resolver()
    class Queries {
      @Query(() => Result, { complexity })
      slow() {
        started.resolve(undefined);
        return slow.promise;
      }

      @Query(() => Int, { complexity })
      async fail() {
        await started.promise;
        throw new Error("failed");
      }
    }

    const { adjust, http } = await start(Queries, limit);
    const response = await http
      .post("/graphql")
      .send({ query: "{ slow { value } fail }" });
    slow.resolve(new Result());
    await setImmediate();
    expect(response.body).toMatchObject({
      data: null,
      errors: [{ path: ["fail"] }],
    });
    expect(child).not.toHaveBeenCalled();
    if (limit) {
      expect(response.body).toMatchObject({
        extensions: { cost: { requestedQueryCost: 4, actualQueryCost: 4 } },
      });
      expect(actual).not.toHaveBeenCalled();
      expect(adjust.mock.calls.map(([input]) => input.points)).toEqual([-4]);
    }
  },
);

it("does not resolve or charge late children from a failed event during the next event", async () => {
  const lateValue = vi.fn(() => 1);
  const pending = Promise.withResolvers<{ value: () => number }>();

  @ObjectType()
  class Child {
    @Field(() => Int) value!: number;
  }

  @ObjectType()
  class Change {
    @Field(() => Int) check!: number;
    @Field(() => Child) nested!: Child;
  }

  @Resolver()
  class Changes {
    @Query(() => Int)
    count() {
      return 0;
    }

    @Subscription(() => Change)
    async *changes() {
      yield {
        changes: {
          check: () => Promise.reject(new Error("failed")),
          nested: () => pending.promise,
        },
      };
      yield {
        changes: {
          check: async () => {
            // Complete the previous parent while this event owns the reservation.
            pending.resolve({ value: lateValue });
            await setImmediate();
            return 1;
          },
          nested: { value: 2 },
        },
      };
    }
  }

  const { adjust, http } = await start(Changes);
  const response = await http
    .post("/graphql")
    .set("Accept", "text/event-stream")
    .send({ query: "subscription { changes { check nested { value } } }" });
  const cost = { requestedQueryCost: 4, actualQueryCost: 4 };
  expect(sseEvents(response.text)).toMatchObject([
    { errors: [{ path: ["changes", "check"] }], extensions: { cost } },
    {
      data: { changes: { check: 1, nested: { value: 2 } } },
      extensions: { cost },
    },
  ]);
  expect(lateValue).not.toHaveBeenCalled();
  expect(adjust.mock.calls.map(([input]) => input.points)).toEqual([-4, -4]);
});
