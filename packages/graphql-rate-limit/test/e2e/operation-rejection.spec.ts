/// <reference lib="es2024.promise" />

import { setImmediate } from "node:timers/promises";

import { HeaderMap } from "@apollo/server";
import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  GraphQLForbiddenError,
  GraphQLModule,
  GraphQLUnauthenticatedError,
  Int,
  Mutation,
  Plugin,
  Query,
  Resolver,
  withFieldArgsTransform,
} from "@nest-boot/graphql";
import { Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { GraphQLError } from "graphql";
import request from "supertest";

import { MemoryGraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";

const write = vi.fn(() => 1);

@Resolver()
class Counter {
  @Query(() => Int)
  count() {
    return 0;
  }

  @Mutation(() => Int)
  increment() {
    return write();
  }
}

it.each(["before", "after"])(
  "does not reserve points when another plugin rejects %s argument preparation finishes",
  async (phase) => {
    const started = Promise.withResolvers<undefined>();
    const resume = Promise.withResolvers<undefined>();
    const driver = new MemoryGraphQLRateLimitDriver();
    const adjust = vi.spyOn(driver, "adjust");
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          transformSchema: (schema) =>
            mapSchema(schema, {
              [MapperKind.MUTATION_ROOT_FIELD]: (field) =>
                withFieldArgsTransform(field, async (args) => {
                  started.resolve(undefined);
                  if (phase === "before") {
                    await resume.promise;
                  }
                  return args;
                }),
            }),
          plugins: [
            {
              requestDidStart: async () => ({
                async didResolveOperation() {
                  await started.promise;
                  if (phase === "after") {
                    await setImmediate();
                  }
                  throw new GraphQLError("Denied", {
                    extensions: { code: "FORBIDDEN", http: { status: 403 } },
                  });
                },
              }),
            },
          ],
        }),
        GraphQLRateLimitModule.forRoot({ driver }),
      ],
      providers: [Counter],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    try {
      await app.init();
      const response = await request(app.getHttpServer())
        .post("/graphql")
        .send({ query: "mutation { increment }" })
        .expect(403);
      expect(response.body).toMatchObject({
        errors: [{ extensions: { code: "FORBIDDEN" } }],
      });
      resume.resolve(undefined);
      await setImmediate();
      expect(adjust).not.toHaveBeenCalled();
      expect(write).not.toHaveBeenCalled();
    } finally {
      resume.resolve(undefined);
      await app.close();
    }
  },
);

it("leaves cached responses alone and formats a rejected reservation", async () => {
  const driver = new MemoryGraphQLRateLimitDriver();
  const adjust = vi.spyOn(driver, "adjust");
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        formatError: (error) => ({ ...error, message: "Try again later" }),
        plugins: [
          {
            requestDidStart: async () => ({
              responseForOperation: async ({ operationName }) =>
                operationName === "Cached"
                  ? {
                      http: { headers: new HeaderMap() },
                      body: {
                        kind: "single",
                        singleResult: { data: { count: 12 } },
                      },
                    }
                  : null,
            }),
          },
        ],
      }),
      GraphQLRateLimitModule.forRoot({
        driver,
        maximumAvailable: 5,
        defaultComplexity: 1,
      }),
    ],
    providers: [Counter],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const http = request(app.getHttpServer());
    const cached = await http
      .post("/graphql")
      .send({ query: "query Cached { count }" })
      .expect(200);
    expect(cached.body).toEqual({ data: { count: 12 } });
    expect(adjust).not.toHaveBeenCalled();
    const blocked = await http
      .post("/graphql")
      .send({ query: "mutation { increment }" })
      .expect(429);
    expect(blocked.body).toEqual({
      errors: [
        {
          message: "Try again later",
          extensions: { code: "TOO_MANY_REQUESTS" },
        },
      ],
    });
    expect(adjust).toHaveBeenCalledOnce();
    expect(write).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

it.each([
  { maxRecursiveSelections: undefined, spreads: 100 },
  { maxRecursiveSelections: 200, spreads: 2 },
])(
  "checks the recursive selection limit before operation hooks ($maxRecursiveSelections)",
  async ({ maxRecursiveSelections, spreads }) => {
    const accepted = vi.fn(async () => undefined);
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          maxRecursiveSelections,
          plugins: [
            {
              requestDidStart: async () => ({ didResolveOperation: accepted }),
            },
          ],
        }),
        GraphQLRateLimitModule.forRoot(),
      ],
      providers: [Counter],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    try {
      await app.init();
      // Each spread counts once plus its 99 selections. Execution merges them.
      const fields = Array.from({ length: 99 }, (_, i) => `v${i}:count`).join(
        " ",
      );
      const run = (extra: string) =>
        request(app.getHttpServer())
          .post("/graphql")
          .send({
            query: `{ ${"...Part ".repeat(spreads)} ${extra} } fragment Part on Query { ${fields} }`,
          });
      const result = await run("").expect(200);
      expect(result.body).toMatchObject({ data: { v0: 0 } });
      const rejected = await run("__typename").expect(400);
      expect(rejected.body).toMatchObject({
        errors: [
          {
            extensions: {
              validationErrorCode: "MAX_RECURSIVE_SELECTIONS_EXCEEDED",
            },
          },
        ],
      });
      expect(accepted).toHaveBeenCalledOnce();
    } finally {
      await app.close();
    }
  },
);

it.each([
  [new GraphQLUnauthenticatedError(), 401],
  [new GraphQLForbiddenError(), 403],
  [
    new GraphQLError("Denied", {
      extensions: { code: "FORBIDDEN", http: { status: 409 } },
    }),
    409,
  ],
] as const)(
  "preserves the rejection status before execution for %s",
  async (error, status) => {
    const driver = new MemoryGraphQLRateLimitDriver();
    const adjust = vi.spyOn(driver, "adjust");
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          transformSchema: (schema) =>
            mapSchema(schema, {
              [MapperKind.MUTATION_ROOT_FIELD]: (field) =>
                withFieldArgsTransform(field, () => {
                  throw error;
                }),
            }),
        }),
        GraphQLRateLimitModule.forRoot({ driver }),
      ],
      providers: [Counter],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    try {
      await app.init();
      const response = await request(app.getHttpServer())
        .post("/graphql")
        .send({ query: "mutation { increment }" })
        .expect(status);
      expect(response.body).toMatchObject({
        errors: [{ extensions: { code: error.extensions.code } }],
      });
      expect(adjust).not.toHaveBeenCalled();
      expect(write).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  },
);

@Plugin()
class DenyPlugin {
  async requestDidStart() {
    return {
      async responseForOperation() {
        return {
          http: { status: 403, headers: new HeaderMap() },
          body: {
            kind: "single",
            singleResult: { errors: [{ message: "Denied" }] },
          },
        };
      },
    };
  }
}

@Module({ providers: [DenyPlugin] })
class AccessModule {}

it.each([true, false])(
  "does not debit a plugin response regardless of module order (limiter first=%s)",
  async (first) => {
    const driver = new MemoryGraphQLRateLimitDriver();
    const adjust = vi.spyOn(driver, "adjust");
    const limiter = GraphQLRateLimitModule.forRoot({ driver });
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({ autoSchemaFile: true }),
        ...(first ? [limiter, AccessModule] : [AccessModule, limiter]),
      ],
      providers: [Counter],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    try {
      await app.init();
      write.mockClear();
      await request(app.getHttpServer())
        .post("/graphql")
        .send({ query: "mutation { increment }" })
        .expect(403);
      expect(write).not.toHaveBeenCalled();
      expect(adjust).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  },
);
