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
  { operation: "query { read }", limit: true },
  { operation: "mutation { write }", limit: true },
  { operation: "query { read }", limit: false },
  { operation: "mutation { write }", limit: false },
])(
  "stops $operation on disconnect during argument preparation (limit=$limit)",
  async ({ operation, limit }) => {
    const preparing = Promise.withResolvers<undefined>();
    const resume = Promise.withResolvers<undefined>();
    const closed = Promise.withResolvers<undefined>();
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
          transformSchema: (schema) =>
            mapSchema(schema, {
              [MapperKind.ROOT_FIELD]: (field) =>
                withFieldArgsTransform(field, async (args) => {
                  preparing.resolve(undefined);
                  await resume.promise;
                  return { ...args };
                }),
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
      await preparing.promise;
      controller.abort();
      await expect(response).rejects.toMatchObject({ name: "AbortError" });
      await closed.promise;
      resume.resolve(undefined);
      await setImmediate();
      expect(adjust).not.toHaveBeenCalled();
      expect(resolve).not.toHaveBeenCalled();
    } finally {
      resume.resolve(undefined);
      controller.abort();
      await app.close();
    }
  },
);
