/// <reference lib="es2024.promise" />

import { setImmediate } from "node:timers/promises";

import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  type FieldArgsTransform,
  GraphQLModule,
  Int,
  Mutation,
  Plugin,
  Query,
  Resolver,
  withFieldArgsTransform,
} from "@nest-boot/graphql";
import {
  ForbiddenException,
  Module,
  UnauthorizedException,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { getOperationAST, GraphQLError } from "graphql";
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

it("does not prepare arguments or reserve points when an earlier plugin rejects", async () => {
  const prepare = vi.fn();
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
                prepare();
                return args;
              }),
          }),
        plugins: [
          {
            async onExecute() {
              await setImmediate();
              throw new GraphQLError("Denied", {
                extensions: { code: "FORBIDDEN", http: { status: 403 } },
              });
            },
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
    expect(prepare).not.toHaveBeenCalled();
    expect(adjust).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

it.each([false, true])(
  "prepares all selected arguments before the first mutation write (limit=%s)",
  async (limit) => {
    const driver = new MemoryGraphQLRateLimitDriver();
    const adjust = vi.spyOn(driver, "adjust");
    const prepare = vi.fn<FieldArgsTransform>((args, { fieldNodes }) => {
      if (fieldNodes[0].alias?.value === "invalid") {
        throw new GraphQLError("Invalid selection", {
          extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
        });
      }
      return args;
    });
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          transformSchema: (schema) =>
            mapSchema(schema, {
              [MapperKind.MUTATION_ROOT_FIELD]: (field) =>
                withFieldArgsTransform(field, prepare),
            }),
        }),
        ...(limit ? [GraphQLRateLimitModule.forRoot({ driver })] : []),
      ],
      providers: [Counter],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    try {
      await app.init();
      write.mockClear();
      const send = (skip: boolean) =>
        request(app.getHttpServer()).post("/graphql").send({
          query:
            "mutation($skip: Boolean!) { first: increment invalid: increment @skip(if: $skip) }",
          variables: { skip },
        });
      const rejected = await send(false);
      expect.soft(write).not.toHaveBeenCalled();
      expect(adjust).not.toHaveBeenCalled();
      expect(rejected.status).toBe(400);
      expect(rejected.body).toEqual({
        errors: [
          {
            message: "Invalid selection",
            extensions: { code: "BAD_USER_INPUT" },
          },
        ],
      });
      prepare.mockClear();
      const accepted = await send(true).expect(200);
      expect(accepted.body.data).toEqual({ first: 1 });
      expect(prepare).toHaveBeenCalledOnce();
      expect(write).toHaveBeenCalledOnce();
    } finally {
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

        plugins: [
          {
            onExecute({ args, setResultAndStopExecution }) {
              if (
                getOperationAST(args.document, args.operationName)?.name
                  ?.value === "Cached"
              ) {
                setResultAndStopExecution({ data: { count: 12 } });
              }
            },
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
          message: "Too Many Requests",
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
              onExecute: accepted,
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
          .set("Accept", "application/graphql-response+json")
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
  [new UnauthorizedException(), 401, "UNAUTHORIZED"],
  [new ForbiddenException(), 403, "FORBIDDEN"],
  [
    new GraphQLError("Invalid", { extensions: { code: "BAD_USER_INPUT" } }),
    200,
    "BAD_USER_INPUT",
  ],
  [
    new GraphQLError("Denied", {
      extensions: { code: "FORBIDDEN", http: { status: 409 } },
    }),
    409,
    "FORBIDDEN",
  ],
] as const)(
  "lets Yoga choose the status of a rejected operation for %s",
  async (error, status, code) => {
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
        errors: [{ extensions: { code } }],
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
  onExecute() {
    throw new GraphQLError("Denied", { extensions: { http: { status: 403 } } });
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
