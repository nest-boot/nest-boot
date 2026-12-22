/// <reference lib="es2024.promise" />

import { setImmediate } from "node:timers/promises";

import {
  Field,
  GraphQLModule,
  Int,
  ObjectType,
  Query,
  Resolver,
  Subscription,
} from "@nest-boot/graphql";
import type { INestApplication, Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";
import { sseEvents } from "../sse-events.fixture.js";

const start = async (resolver: Type, limit = true) => {
  const driver = new MemoryGraphQLRateLimitDriver();
  const adjust = vi.spyOn(driver, "adjust");
  const moduleRef = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true, debug: false }),
      ...(limit
        ? [GraphQLRateLimitModule.forRoot({ driver, defaultCost: 1 })]
        : []),
    ],
    providers: [resolver],
  }).compile();
  let app: INestApplication | undefined;
  try {
    const createdApp = moduleRef.createNestApplication({ logger: false });
    app = createdApp;
    await createdApp.init();
    return {
      adjust,
      close: () => createdApp.close(),
      http: request(createdApp.getHttpServer()),
    };
  } catch (error) {
    await (app ?? moduleRef).close();
    throw error;
  }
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
    const cost = vi.fn(() => 1);

    @Resolver()
    class Queries {
      @Query(() => Result, { cost })
      slow() {
        started.resolve(undefined);
        return slow.promise;
      }

      @Query(() => Int, { cost: 2 })
      async fail() {
        await started.promise;
        throw new Error("failed");
      }
    }

    const { adjust, close, http } = await start(Queries, limit);
    try {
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
        expect(cost).toHaveBeenCalledOnce();
        expect(adjust.mock.calls.map(([input]) => input.points)).toEqual([-4]);
      }
    } finally {
      await close();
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

  const { adjust, close, http } = await start(Changes);
  try {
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
  } finally {
    await close();
  }
});
