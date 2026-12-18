import { HeaderMap } from "@apollo/server";
import {
  GraphQLModule,
  type GraphQLModuleOptions,
  Query,
  Resolver,
  ResolverDecoratorHost,
  Subscription,
} from "@nest-boot/graphql";
import { UnauthorizedException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { GraphQLError, type GraphQLFormattedError } from "graphql";

const open = vi.fn();
const deliver = vi.fn();

@Resolver()
class Operations {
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
        includeStacktraceInErrorResponses: false,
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

it.each([
  { status: 403, result: { errors: [{ message: "Denied" }] } },
  { status: 200, result: { data: { changes: "cached" } } },
])(
  "returns an application plugin response ($status) without opening the source",
  async ({ status, result }) => {
    const { app, send } = await start({
      plugins: [
        {
          async requestDidStart() {
            return {
              async responseForOperation() {
                return {
                  http: { status, headers: new HeaderMap() },
                  body: { kind: "single", singleResult: result },
                };
              },
            };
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
    const formatError = vi.fn((formatted: GraphQLFormattedError) => formatted);
    const { app, send } = await start({
      context: async () => {
        throw error;
      },
      formatError,
    });
    try {
      const http = await send(false);
      expect.soft(http.status).toBe(status);
      const result = { errors: [{ message, extensions: { code } }] };
      expect.soft(await http.json()).toEqual(result);
      const event = await (await send(true)).text();
      expect.soft(event).toContain(JSON.stringify(result));
      expect(event).toContain("event: complete");
      expect(formatError).toHaveBeenCalledTimes(2);
      expect(open).not.toHaveBeenCalled();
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
