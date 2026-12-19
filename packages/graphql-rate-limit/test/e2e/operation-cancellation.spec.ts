/// <reference lib="es2024.promise" />

import { setImmediate } from "node:timers/promises";

import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  GraphQLModule,
  Int,
  Mutation,
  Query,
  Resolver,
  withFieldArgsTransform,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";

it.each([
  { operation: "query { read }", limit: true, phase: "before" },
  { operation: "query { read }", limit: false, phase: "before" },
  { operation: "query { read }", limit: true, phase: "during" },
  { operation: "mutation { write }", limit: true, phase: "during" },
  { operation: "query { read }", limit: false, phase: "during" },
  { operation: "mutation { write }", limit: false, phase: "during" },
])(
  "stops $operation on disconnect $phase argument preparation (limit=$limit)",
  async ({ operation, limit, phase }) => {
    const paused = Promise.withResolvers<undefined>();
    const resume = Promise.withResolvers<undefined>();
    const closed = Promise.withResolvers<undefined>();
    const prepare = vi.fn(async (args: Record<string, unknown>) => {
      paused.resolve(undefined);
      await resume.promise;
      return { ...args };
    });
    const resolve = vi.fn(() => 1);

    @Resolver()
    class Operations {
      @Query(() => Int, { complexity: 5 })
      read() {
        return resolve();
      }

      @Mutation(() => Int)
      write() {
        return resolve();
      }
    }

    const driver = new MemoryGraphQLRateLimitDriver();
    const adjust = vi.spyOn(driver, "adjust");
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          context: ({ res }) => {
            res.once("close", () => {
              closed.resolve(undefined);
            });
            return {};
          },
          plugins: [
            {
              async onExecute() {
                if (phase === "before") {
                  paused.resolve(undefined);
                  await resume.promise;
                }
              },
            },
          ],
          transformSchema: (schema) =>
            mapSchema(schema, {
              [MapperKind.ROOT_FIELD]: (field) =>
                withFieldArgsTransform(field, prepare),
            }),
        }),
        ...(limit ? [GraphQLRateLimitModule.forRoot({ driver })] : []),
      ],
      providers: [Operations],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    const controller = new AbortController();
    try {
      await app.listen(0, "127.0.0.1");
      const response = fetch((await app.getUrl()) + "/graphql", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: operation }),
        signal: controller.signal,
      });
      await paused.promise;
      controller.abort();
      await expect(response).rejects.toMatchObject({ name: "AbortError" });
      await closed.promise;
      resume.resolve(undefined);
      await setImmediate();
      expect(prepare).toHaveBeenCalledTimes(phase === "before" ? 0 : 1);
      expect(adjust).not.toHaveBeenCalled();
      expect(resolve).not.toHaveBeenCalled();
    } finally {
      resume.resolve(undefined);
      controller.abort();
      await app.close();
    }
  },
);
