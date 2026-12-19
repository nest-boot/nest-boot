import {
  GraphQLModule,
  type GraphQLModuleOptions,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
  Subscription,
} from "@nest-boot/graphql";
import { NotFoundException, UnauthorizedException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { GraphQLError } from "graphql";

const open = vi.fn();

@ObjectType()
class Account {}

@Resolver(() => Account)
class Operations {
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
    throw new NotFoundException("Missing");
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

  @Query(() => String, { nullable: true })
  domainFailure() {
    throw new GraphQLError("Insufficient balance", {
      cause: new Error("private details"),
      extensions: { code: "INSUFFICIENT_BALANCE" },
    });
  }

  @Subscription(() => String)
  async *expired() {
    yield { expired: "ready" };
    throw new UnauthorizedException("Please sign in");
  }

  @Subscription(() => String, { nullable: true })
  async *invalidEvent() {
    yield { invalidEvent: this.invalid() };
  }

  @Subscription(() => String)
  changes() {
    open();
    return (async function* () {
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
    error: new GraphQLError("Public failure", {
      extensions: { code: "INTERNAL_SERVER_ERROR" },
    }),
    status: 200,
    code: "INTERNAL_SERVER_ERROR",
    message: "Public failure",
  },
  {
    error: new GraphQLError("Denied", { extensions: { code: "FORBIDDEN" } }),
    status: 200,
    code: "FORBIDDEN",
    message: "Denied",
  },
  {
    error: new GraphQLError("Conflict", {
      extensions: { code: "FORBIDDEN", http: { status: 409 } },
    }),
    status: 409,
    code: "FORBIDDEN",
    message: "Conflict",
  },
  {
    error: new UnauthorizedException("Sign in"),
    status: 401,
    code: "UNAUTHORIZED",
    message: "Sign in",
  },
])(
  "maps context failure $message consistently before execution ($status)",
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
      const response = await send(true);
      expect.soft(response.status).toBe(status);
      const event = await response.text();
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
              extensions: expect.objectContaining({ code: "NOT_FOUND" }),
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

it.each([false, true])(
  "propagates a Yoga plugin rejection before execution (sse=%s)",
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
    try {
      const response = await send(sse);
      expect(await response.text()).toContain("plugin rejected");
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

it("keeps an explicit resolver error public without disclosing its cause", async () => {
  const { app, send } = await start({});
  try {
    const body = await (await send(false, "{ domainFailure }")).text();
    expect(body).not.toContain("private details");
    expect(JSON.parse(body)).toMatchObject({
      errors: [
        {
          message: "Insufficient balance",
          path: ["domainFailure"],
          extensions: { code: "INSUFFICIENT_BALANCE" },
        },
      ],
    });
  } finally {
    await app.close();
  }
});

it("maps a Nest HTTP exception from the source into the final SSE error", async () => {
  const { app, send } = await start({});
  try {
    const response = await send(true, "subscription { expired }");
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).toContain('"expired":"ready"');
    expect(body).toContain('"code":"UNAUTHORIZED"');
    expect(body).toContain('"message":"Please sign in"');
    expect(body).toContain("event: complete");
  } finally {
    await app.close();
  }
});
