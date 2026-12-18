/// <reference lib="es2024.promise" />

import { setImmediate } from "node:timers/promises";

import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  Args,
  GraphQLModule,
  Int,
  Query,
  Resolver,
  Subscription,
  withFieldArgsTransform,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";

it.each([
  { phase: "debit", points: [1] },
  { phase: "transform", points: [1] },
  { phase: "expansion", points: [1, 4] },
  { phase: "resolution", points: [1, 4] },
])(
  "stops pending event work when the client disconnects during $phase",
  async ({ phase, points }) => {
    const paused = Promise.withResolvers<undefined>();
    const resume = Promise.withResolvers<undefined>();
    const disposed = Promise.withResolvers<undefined>();
    const pause = async (step: string) => {
      if (phase === step) {
        paused.resolve(undefined);
        await resume.promise;
      }
    };

    const resolve = vi.fn(async () => {
      await pause("resolution");
      return 1;
    });

    @Resolver()
    class Counter {
      @Query(() => Int)
      count() {
        return 0;
      }

      @Subscription(() => Int, {
        complexity: ({ args, resolved }) => (resolved ? 0 : (args.n as number)),
        resolve,
      })
      async *changed(@Args("n", { type: () => Int }) _n: number) {
        try {
          yield 1;
        } finally {
          disposed.resolve(undefined);
        }
      }
    }

    const driver = new MemoryGraphQLRateLimitDriver();
    const update = driver.update.bind(driver);
    const writes = vi
      .spyOn(driver, "update")
      .mockImplementation(async (input) => {
        await pause(input.points === 1 ? "debit" : "expansion");
        return await update(input);
      });
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          transformSchema: (schema) =>
            mapSchema(schema, {
              [MapperKind.SUBSCRIPTION_ROOT_FIELD]: (field) =>
                withFieldArgsTransform(field, async (args) => {
                  await pause("transform");
                  return { ...args, n: 5 };
                }),
            }),
        }),
        GraphQLRateLimitModule.forRoot({ driver }),
      ],
      providers: [Counter],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    const controller = new AbortController();
    try {
      await app.listen(0, "127.0.0.1");
      const response = await fetch((await app.getUrl()) + "/graphql", {
        method: "POST",
        headers: {
          accept: "text/event-stream",
          "content-type": "application/json",
        },
        body: JSON.stringify({ query: "subscription { changed(n: 1) }" }),
        signal: controller.signal,
      });
      await response.body?.getReader().read();
      await paused.promise;
      controller.abort();
      await disposed.promise;
      resume.resolve(undefined);
      await setImmediate();
      expect(writes.mock.calls.map(([input]) => input.points)).toEqual(points);
      expect(resolve).toHaveBeenCalledTimes(phase === "resolution" ? 1 : 0);
    } finally {
      resume.resolve(undefined);
      controller.abort();
      await app.close();
    }
  },
);
