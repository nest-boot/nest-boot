/// <reference lib="es2024.promise" />

import {
  GraphQLModule,
  type GraphQLModuleOptions,
  Mutation,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
  ResolverDecoratorHost,
  Subscription,
} from "@nest-boot/graphql";
import { NotFoundException, UnauthorizedException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { GraphQLError } from "graphql";

const save = vi.fn();
const open = vi.fn();
const deliver = vi.fn();

@ObjectType()
class Account {}

@Resolver(() => Account)
class Operations {
  @Mutation(() => String)
  save() {
    save();
    return "saved";
  }

  @Query(() => Account)
  account() {
    return {};
  }

  @Subscription(() => Account)
  async *changed() {
    yield { changed: {} };
  }

  @ResolveField(() => String, { nullable: true })
  privateField(): string {
    throw new Error("private details");
  }

  @ResolveField(() => String, { nullable: true })
  missing(): string {
    throw new NotFoundException("Missing", { errorCode: "ITEM_MISSING" });
  }

  @Query(() => String)
  status() {
    return "ready";
  }

  @Query(() => String, { nullable: true })
  invalid() {
    return { privateNote: "internal value" };
  }

  @Query(() => String, { nullable: true })
  publicFailure() {
    throw new GraphQLError("Public explanation");
  }

  @Subscription(() => String, { nullable: true })
  async *invalidEvent() {
    yield { invalidEvent: this.invalid() };
  }

  @Subscription(() => String)
  async *interrupted() {
    deliver();
    yield { interrupted: "ready" };
    throw new Error("source failure");
  }

  @Subscription(() => String)
  changes() {
    open();
    return (async function* () {
      deliver();
      yield { changes: "ready" };
    })();
  }
}

/**
 * Starts the same operations on the JSON and SSE transports.
 * @param options - Application hooks to exercise.
 * @returns The application and a helper for sending a request.
 */
async function start(options: GraphQLModuleOptions) {
  open.mockClear();
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        debug: false,
        ...options,
      }),
    ],
    providers: [Operations],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  await app.listen(0, "127.0.0.1");
  const url = (await app.getUrl()) + "/graphql";
  const send = async (
    sse: boolean,
    query = sse ? "subscription { changes }" : "{ status }",
  ) =>
    await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: sse ? "text/event-stream" : "application/json",
      },
      body: JSON.stringify({
        query,
      }),
    });
  return { app, send };
}

describe("schema access by environment", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    {
      nodeEnv: "production",
      env: undefined,
      options: {},
      editor: false,
      schema: false,
    },
    {
      nodeEnv: "development",
      env: "false",
      options: {},
      editor: true,
      schema: true,
    },
    {
      nodeEnv: "production",
      env: "1",
      options: {},
      editor: false,
      schema: false,
    },
    {
      nodeEnv: "production",
      env: "true",
      options: {},
      editor: false,
      schema: false,
    },
    {
      nodeEnv: "production",
      env: "false",
      options: { graphiql: true },
      editor: true,
      schema: false,
    },
    {
      nodeEnv: "development",
      env: "true",
      options: { graphiql: false, introspection: false },
      editor: false,
      schema: false,
    },
    {
      nodeEnv: "production",
      env: "false",
      options: { introspection: true },
      editor: false,
      schema: true,
    },
  ])(
    "in $nodeEnv with DEBUG=$env and $options serves GraphiQL=$editor and introspection=$schema",
    async ({ nodeEnv, env, options, editor, schema }) => {
      vi.stubEnv("NODE_ENV", nodeEnv);
      vi.stubEnv("DEBUG", env);
      const { app, send } = await start({ debug: undefined, ...options });
      try {
        const page = await fetch((await app.getUrl()) + "/graphql", {
          headers: { accept: "text/html" },
        });
        expect(
          page.ok && page.headers.get("content-type")?.startsWith("text/html"),
        ).toBe(editor);

        const result = await send(false, "{ __schema { queryType { name } } }");
        if (schema) {
          expect(await result.json()).toEqual({
            data: { __schema: { queryType: { name: "Query" } } },
          });
        } else {
          expect(await result.json()).toMatchObject({
            errors: expect.arrayContaining([
              expect.objectContaining({
                extensions: { code: "GRAPHQL_VALIDATION_FAILED" },
              }),
            ]),
          });
        }
        const query = await send(false, "{ account { privateField } }");
        const message =
          nodeEnv !== "production"
            ? "private details"
            : "Internal server error";
        expect(await query.json()).toMatchObject({ errors: [{ message }] });
      } finally {
        await app.close();
      }
    },
  );
});

it.each([
  { status: 403, result: { errors: [{ message: "Denied" }] } },
  { status: 200, result: { data: { changes: "cached" } } },
])(
  "returns an application plugin response ($status) without opening the source",
  async ({ status, result }) => {
    const { app, send } = await start({
      plugins: [
        {
          onExecute({ setResultAndStopExecution }) {
            setResultAndStopExecution(
              status === 403
                ? {
                    errors: [
                      new GraphQLError("Denied", {
                        extensions: { http: { status } },
                      }),
                    ],
                  }
                : { data: result.data },
            );
          },
          onSubscribe({ setResultAndStopExecution }) {
            setResultAndStopExecution(
              status === 403
                ? { errors: [new GraphQLError("Denied")] }
                : { data: result.data },
            );
          },
        },
      ],
    });
    try {
      const http = await send(false);
      expect.soft(http.status).toBe(status);
      const event = await (await send(true)).text();
      expect.soft(event).toContain(JSON.stringify(result));
      expect(event).toContain("event: complete");
      expect(open).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  },
);

it.each([
  {
    error: new Error("private context"),
    status: 500,
    code: "INTERNAL_SERVER_ERROR",
    message: "Internal server error",
  },
  {
    error: new GraphQLError("Denied", { extensions: { code: "FORBIDDEN" } }),
    status: 403,
    code: "FORBIDDEN",
    message: "Denied",
  },
  {
    error: new UnauthorizedException("Sign in", {
      errorCode: "SESSION_REQUIRED",
    }),
    status: 401,
    code: "SESSION_REQUIRED",
    message: "Sign in",
  },
])(
  "maps context failures consistently before execution ($status)",
  async ({ error, status, code, message }) => {
    const { app, send } = await start({
      context: async () => {
        throw error;
      },
    });
    try {
      const http = await send(false);
      expect.soft(http.status).toBe(status);
      const result = { errors: [{ message, extensions: { code } }] };
      expect.soft(await http.json()).toEqual(result);
      const event = await (await send(true)).text();
      expect.soft(event).toContain(JSON.stringify(result));
      expect(event).toContain("event: complete");
      expect(open).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  },
);

it.each([
  { debug: false, message: "Internal server error" },
  { debug: true, message: "private details" },
])(
  "maps nested field errors consistently in queries and events with debug=$debug",
  async ({ debug, message }) => {
    const { app, send } = await start({ debug });
    try {
      const http = await send(false, "{ account { privateField missing } }");
      const body: unknown = await http.json();
      const stream = await send(
        true,
        "subscription { changed { privateField missing } }",
      );
      const text = await stream.text();
      if (!debug) {
        expect(JSON.stringify(body)).not.toContain("private details");
        expect(text).not.toContain("private details");
      }
      const frame = text.split("\n").find((line) => line.startsWith("data: {"));
      assert(frame);
      const event: unknown = JSON.parse(frame.slice("data: ".length));
      for (const result of [body, event]) {
        expect(result).toMatchObject({
          errors: expect.arrayContaining([
            expect.objectContaining({
              message,
              extensions: expect.objectContaining({
                code: "INTERNAL_SERVER_ERROR",
              }),
            }),
            expect.objectContaining({
              extensions: expect.objectContaining({ code: "ITEM_MISSING" }),
            }),
          ]),
        });
      }
    } finally {
      await app.close();
    }
  },
);

it("masks serialization errors but preserves explicit GraphQL and validation errors", async () => {
  const { app, send } = await start({});
  try {
    const expected = {
      message: "Internal server error",
      extensions: { code: "INTERNAL_SERVER_ERROR" },
    };
    const http = await send(false, "{ invalid publicFailure }");
    expect.soft(await http.json()).toMatchObject({
      errors: expect.arrayContaining([
        expect.objectContaining({ ...expected, path: ["invalid"] }),
        expect.objectContaining({
          message: "Public explanation",
          path: ["publicFailure"],
        }),
      ]),
    });
    const event = await (
      await send(true, "subscription { invalidEvent }")
    ).text();
    expect.soft(event).not.toContain("internal value");
    expect.soft(event).toContain('"code":"INTERNAL_SERVER_ERROR"');
    const validation = await send(false, "{ unknown }");
    expect(await validation.json()).toMatchObject({
      errors: [{ extensions: { code: "GRAPHQL_VALIDATION_FAILED" } }],
    });
  } finally {
    await app.close();
  }
});

it.each(["changes", "interrupted"])(
  "ends the request once after the last %s event",
  async (field) => {
    const { app, send } = await start({});
    const host = app.get(ResolverDecoratorHost);
    const end = vi.fn();
    deliver.mockClear();
    host.setOnRequestStartHook(() => "state");
    host.setOnRequestEndHook(end);
    try {
      const response = await send(true, `subscription { ${field} }`);
      expect(await response.text()).toContain("event: complete");
      expect(end).toHaveBeenCalledOnce();
      expect.soft(end).toHaveBeenCalledAfter(deliver);
      expect(end).toHaveBeenCalledWith(
        expect.objectContaining({
          state: "state",
          errors:
            field === "changes"
              ? undefined
              : [expect.objectContaining({ message: "Internal server error" })],
        }),
      );
    } finally {
      await app.close();
    }
  },
);

it.each(["throw", "reject"])(
  "preserves a committed mutation when the end hook fails (%s)",
  async (failure) => {
    const { app, send } = await start({});
    const end = vi.fn(() => {
      const error = new Error("instrumentation failed");
      if (failure === "throw") {
        throw error;
      }
      return Promise.reject(error);
    });
    app.get(ResolverDecoratorHost).setOnRequestEndHook(end);
    save.mockClear();
    try {
      const response = await send(false, "mutation { save }");
      expect(save).toHaveBeenCalledOnce();
      expect(end).toHaveBeenCalledOnce();
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: { save: "saved" } });
    } finally {
      await app.close();
    }
  },
);

it.each([false, true])(
  "ends a started operation once when a plugin rejects (sse=%s)",
  async (sse) => {
    const failure = new GraphQLError("plugin rejected");
    const { app, send } = await start({
      plugins: [
        {
          onSubscribe() {
            throw failure;
          },
          onExecute() {
            throw failure;
          },
        },
      ],
    });
    const host = app.get(ResolverDecoratorHost);
    const begin = vi.fn(() => Promise.resolve("trace"));
    const end = vi.fn();
    host.setOnRequestStartHook(begin);
    host.setOnRequestEndHook(end);
    try {
      const response = await send(sse);
      expect(await response.text()).toContain("plugin rejected");
      expect(begin).toHaveBeenCalledOnce();
      expect(end).toHaveBeenCalledOnce();
      expect(end).toHaveBeenCalledWith(
        expect.objectContaining({ state: "trace", errors: [failure] }),
      );
      expect(open).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  },
);

it("keeps HTTP 500 for context failures while debugging", async () => {
  const { app, send } = await start({
    debug: true,
    context: () => {
      throw new Error("setup failed");
    },
  });
  try {
    const response = await send(false);
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      errors: [
        {
          message: "setup failed",
          extensions: { code: "INTERNAL_SERVER_ERROR" },
        },
      ],
    });
  } finally {
    await app.close();
  }
});

it("does not end an operation whose start hook failed", async () => {
  const { app, send } = await start({});
  const host = app.get(ResolverDecoratorHost);
  const end = vi.fn();
  host.setOnRequestStartHook(() => Promise.reject(new Error("start failed")));
  host.setOnRequestEndHook(end);
  try {
    expect((await send(false)).status).toBe(500);
    expect(end).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

it("reports missing required variables to both HTTP and SSE", async () => {
  const { app, send } = await start({});
  try {
    for (const sse of [false, true]) {
      const operation = sse ? "subscription" : "query";
      const field = sse ? "changed" : "account";
      const response = await send(
        sse,
        `${operation}($a: Boolean!, $b: Boolean!, $c: Boolean!) {
        ${field} {
          privateField @include(if: $a)
          missing @include(if: $b)
          __typename @include(if: $c)
        }
      }`,
      );
      const text = await response.text();
      expect(text).toContain("$a");
      expect(text).not.toContain("private details");
    }
  } finally {
    await app.close();
  }
});
