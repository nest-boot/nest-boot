// Adapted from nestjs/graphql's Apollo shared-context, lifecycle and HTTP status tests.
import {
  CONTEXT,
  Context,
  Field,
  GraphQLModule,
  ObjectType,
  Plugin,
  Query,
  ResolveField,
  Resolver,
  ResolverDecoratorHost,
  Subscription,
} from "@nest-boot/graphql";
import {
  BadGatewayException,
  Catch,
  type INestApplication,
  Inject,
  InternalServerErrorException,
  NotFoundException,
  Scope,
  UnauthorizedException,
  UseFilters,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Request } from "express";
import { GraphQLError } from "graphql";

class RequestFailure extends Error {}

@Catch(RequestFailure)
class RequestFailureFilter {
  constructor(@Inject(CONTEXT) private readonly context: { req: Request }) {}

  catch() {
    return new GraphQLError("provider failed", {
      extensions: { requestId: this.context.req.headers["x-request-id"] },
    });
  }
}

@Resolver()
@UseFilters(RequestFailureFilter)
class ScopedResolver {
  constructor(@Inject("REQUEST_DATA") private readonly data: string) {}

  @Query(() => String)
  requestData() {
    return this.data;
  }
}

@ObjectType()
class Account {
  @Field(() => String, { nullable: true })
  get owner(): string {
    throw new UnauthorizedException("Please sign in");
  }

  @Field(() => String, { nullable: true })
  get gateway(): string {
    throw new BadGatewayException(new Error("private upstream response"));
  }

  @Field(() => String, { nullable: true })
  get label(): string {
    throw new BadGatewayException("private gateway details");
  }

  @Field(() => String, { nullable: true })
  get note(): Promise<string> {
    return Promise.reject(new Error("private note details"));
  }
}

@Resolver(() => Account)
class RequestResolver {
  @Query(() => Account)
  account() {
    return new Account();
  }

  @ResolveField(() => String, { nullable: true })
  identity(): string {
    throw new UnauthorizedException("Sign in first");
  }

  @ResolveField(() => String, { nullable: true })
  profile(): string {
    throw new InternalServerErrorException(
      new Error("private upstream details"),
    );
  }

  @Query(() => String)
  requestId(@Context("req") req: Request) {
    return req.headers["x-request-id"];
  }

  @Query(() => String)
  restricted(): string {
    throw new GraphQLError("denied", {
      extensions: { code: "FORBIDDEN", http: { status: 403 } },
    });
  }
}

describe("Apollo requests", () => {
  const shared = { tenant: "shared" };
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          fieldResolverEnhancers: [],
          debug: false,
          context: () => shared,
          includeStacktraceInErrorResponses: false,
          formatError: (error) => error,
        }),
      ],
      providers: [
        RequestResolver,
        ScopedResolver,
        {
          provide: "REQUEST_DATA",
          scope: Scope.REQUEST,
          inject: [CONTEXT],
          useFactory: ({ req }: { req: Request }) => {
            const id = req.headers["x-request-id"];
            if (id === "failed") {
              throw new RequestFailure();
            }
            return id;
          },
        },
      ],
    }).compile();
    app = module.createNestApplication({ logger: false });
    await app.listen(0, "127.0.0.1");
    url = (await app.getUrl()) + "/graphql";
  });

  afterAll(async () => {
    await app.close();
  });

  const post = async (query: string, id = "test") =>
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-request-id": id },
      body: JSON.stringify({ query }),
    });

  it("gives concurrent requests independent contexts when the factory returns one object", async () => {
    const ids = ["one", "two", "three"];
    const responses = await Promise.all(
      ids.map(async (id) => {
        const response = await post("{ requestId }", id);
        return (await response.json()) as unknown;
      }),
    );
    expect(responses).toEqual(
      ids.map((requestId) => ({ data: { requestId } })),
    );
    expect(Reflect.ownKeys(shared)).toEqual(["tenant"]);
  });

  it("keeps execution errors at 200 and reports request errors at 400", async () => {
    const execution = await post("{ restricted }");
    expect(execution.status).toBe(200);
    expect(await execution.json()).toMatchObject({
      errors: [{ extensions: { code: "FORBIDDEN" } }],
    });
    expect((await post("{ unknown }")).status).toBe(400);
  });

  it("routes request-scoped provider failures through the matching request filter", async () => {
    const failure = await post("{ requestData }", "failed");
    expect(await failure.json()).toMatchObject({
      errors: [
        { message: "provider failed", extensions: { requestId: "failed" } },
      ],
    });
    const success = await post("{ requestData }", "next");
    expect(await success.json()).toEqual({ data: { requestData: "next" } });
  });

  it("maps nested failures with an empty enhancer list", async () => {
    const response = await post("{ account { identity profile } }");
    const body = (await response.json()) as unknown;
    expect(body).toMatchObject({
      errors: expect.arrayContaining([
        expect.objectContaining({
          message: "Sign in first",
          extensions: expect.objectContaining({ code: "UNAUTHORIZED" }),
        }),
        expect.objectContaining({
          message: "Internal server error",
          extensions: expect.objectContaining({
            code: "INTERNAL_SERVER_ERROR",
          }),
        }),
      ]),
    });
    expect(JSON.stringify(body)).not.toContain("private upstream details");
  });

  it("masks synchronous and asynchronous property errors without a field resolver", async () => {
    const body: unknown = await (
      await post("{ account { label note owner } }")
    ).json();
    expect(body).toMatchObject({
      data: { account: { label: null, note: null } },
      errors: expect.arrayContaining([
        expect.objectContaining({
          message: "Internal server error",
          path: ["account", "label"],
          extensions: expect.objectContaining({ code: "BAD_GATEWAY" }),
        }),
        expect.objectContaining({
          message: "Internal server error",
          path: ["account", "note"],
        }),
        expect.objectContaining({
          message: "Please sign in",
          path: ["account", "owner"],
          extensions: expect.objectContaining({ code: "UNAUTHENTICATED" }),
        }),
      ]),
    });
    expect(JSON.stringify(body)).not.toContain("private");
  });

  it("does not serve GraphQL below the endpoint path", async () => {
    const response = await fetch(url + "/extra", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "{ requestId }" }),
    });
    expect(response.status).toBe(404);
  });

  it("pairs start and end hooks once per operation, including validation failures", async () => {
    const host = app.get(ResolverDecoratorHost);
    const start = vi.fn(({ query }: { query?: string }) =>
      Promise.resolve(query),
    );
    const end = vi.fn();
    host.setOnRequestStartHook(start);
    host.setOnRequestEndHook(end);
    expect(host.getOnRequestStartHook()).toBe(start);
    expect(host.getOnRequestEndHook()).toBe(end);
    await post("{ requestId }");
    await post("{ unknown }");
    expect(start).toHaveBeenCalledTimes(2);
    expect(end).toHaveBeenCalledTimes(2);
    expect(end).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ state: "{ requestId }", errors: undefined }),
    );
    expect(end).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        state: "{ unknown }",
        errors: [expect.any(GraphQLError)],
      }),
    );
  });
});

@Plugin()
class AuditPlugin {
  readonly requestDidStart = vi.fn(() => Promise.resolve({}));
}

it("discovers a plugin once through aliases and respects custom HTTP status handling", async () => {
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        context: { tenant: "shared" },
        path: "api/",
        preserveHttpStatusForExecutionErrors: false,
        autoTransformHttpErrors: false,
      }),
    ],
    providers: [
      RequestResolver,
      AuditPlugin,
      { provide: "AUDIT", useExisting: AuditPlugin },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    const host = app.get(ResolverDecoratorHost);
    const calls = vi.fn();
    const decorate =
      (handler: (...args: unknown[]) => unknown) =>
      (...args: unknown[]) => {
        calls();
        return handler(...args);
      };
    host.setDecorator(decorate);
    expect(host.getDecorator()).toBe(decorate);
    await app.listen(0, "127.0.0.1");
    const response = await fetch((await app.getUrl()) + "/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "{ restricted }" }),
    });
    expect(response.status).toBe(403);
    expect(app.get(AuditPlugin).requestDidStart).toHaveBeenCalledOnce();
    expect(calls).toHaveBeenCalledOnce();
  } finally {
    await app.close();
  }
});

it("rejects request-scoped plugins at startup", async () => {
  const module = await Test.createTestingModule({
    imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
    providers: [
      RequestResolver,
      { provide: AuditPlugin, useClass: AuditPlugin, scope: Scope.REQUEST },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await expect(app.init()).rejects.toThrow(/AuditPlugin.*singleton/);
  } finally {
    await app.close();
  }
});

@Catch(RequestFailure)
class PublicFailureFilter {
  catch() {
    return new GraphQLError("service unavailable");
  }
}

@Resolver()
class ServiceResolver {
  constructor(@Inject("SERVICE") private readonly service: string) {}
  @Query(() => String)
  status() {
    return this.service;
  }
}

it("reuses the global error filter when a request-scoped factory fails", async () => {
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true, context: () => undefined }),
    ],
    providers: [
      ServiceResolver,
      {
        provide: "SERVICE",
        scope: Scope.REQUEST,
        useFactory: () => {
          throw new RequestFailure();
        },
      },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  app.useGlobalFilters(new PublicFailureFilter());
  try {
    await app.listen(0, "127.0.0.1");
    for (let request = 0; request < 2; request++) {
      const res = await fetch((await app.getUrl()) + "/graphql", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: "{ status }" }),
      });
      expect(await res.json()).toMatchObject({
        errors: [{ message: "service unavailable" }],
      });
    }
  } finally {
    await app.close();
  }
});

it("maps unhandled nested field errors in queries and subscription events", async () => {
  @Resolver(() => Account)
  class NestedResolver {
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
  }

  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        debug: false,
        includeStacktraceInErrorResponses: false,
      }),
    ],
    providers: [NestedResolver],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.listen(0, "127.0.0.1");
    const response = await fetch((await app.getUrl()) + "/graphql", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        query: "{account { privateField missing }}",
      }),
    });
    const body: unknown = await response.json();
    expect(JSON.stringify(body)).not.toContain("private details");
    const stream = await fetch((await app.getUrl()) + "/graphql", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "text/event-stream",
      },
      body: JSON.stringify({
        query: "subscription { changed { privateField missing } }",
      }),
    });
    const event = await stream.text();
    expect(event).not.toContain("private details");
    expect(event).toContain("INTERNAL_SERVER_ERROR");
    expect(event).toContain("ITEM_MISSING");
    expect(body).toMatchObject({
      errors: expect.arrayContaining([
        expect.objectContaining({ message: "Internal server error" }),
        expect.objectContaining({
          extensions: expect.objectContaining({ code: "ITEM_MISSING" }),
        }),
      ]),
    });
  } finally {
    await app.close();
  }
});

it("omits upstream Error objects from HTTP exception responses even in debug mode", async () => {
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        debug: true,
        includeStacktraceInErrorResponses: false,
      }),
    ],
    providers: [RequestResolver],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.listen(0, "127.0.0.1");
    const response = await fetch((await app.getUrl()) + "/graphql", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "{ account { gateway } }" }),
    });
    const body: unknown = await response.json();
    expect(body).toMatchObject({
      errors: [
        {
          path: ["account", "gateway"],
          message: "Bad Gateway",
          extensions: {
            status: 502,
            originalError: { statusCode: 502, message: "Bad Gateway" },
          },
        },
      ],
    });
    expect(JSON.stringify(body)).not.toContain("private upstream response");
  } finally {
    await app.close();
  }
});
