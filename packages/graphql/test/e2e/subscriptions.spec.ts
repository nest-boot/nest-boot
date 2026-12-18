import { EventEmitter, on, once } from "node:events";

import {
  type INestApplication,
  NotFoundException,
  UseGuards,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Request } from "express";
import { createClient } from "graphql-sse";

import {
  Args,
  Context,
  GraphQLModule,
  Int,
  Mutation,
  Query,
  Resolver,
  ResolverDecoratorHost,
  Subscription,
} from "../../src/index.js";

describe("GraphQL over SSE", () => {
  const source = new EventEmitter();
  const sourceStarts = vi.fn();
  const lateResolve = vi.fn(() => 1);
  const logError = vi.fn();
  const mutate = vi.fn(() => 1);
  const canActivate = vi.fn(() => true);
  const operation = vi.fn();
  const sendResponse = vi.fn(() => Promise.resolve());
  let app: INestApplication;
  let url: string;

  @Resolver()
  class CounterResolver {
    @Query(() => Int)
    count() {
      return 0;
    }

    @Mutation(() => Int)
    increment() {
      return mutate();
    }

    @UseGuards({ canActivate })
    @Subscription(() => Int, {
      filter: (value: number) => value > 1,
      resolve: (value: number) => value * 2,
    })
    updated(@Context("start") start: number): AsyncIterable<number> {
      return {
        async *[Symbol.asyncIterator]() {
          yield 1;
          yield start;
        },
      };
    }

    @Subscription(() => Int, {
      resolve: (value: number) => {
        if (value === 1) {
          throw new Error("internal details");
        }
        if (value === 2) {
          return Promise.reject(
            new NotFoundException("Missing", { errorCode: "ITEM_MISSING" }),
          );
        }
        return value;
      },
    })
    async *values() {
      yield 1;
      yield 2;
      yield 3;
    }

    @Subscription(() => Int, { resolve: lateResolve })
    async *delayed(@Context("req") req: Request) {
      req.res?.once("close", () => source.emit("closed"));
      try {
        await once(source, "release");
        yield 1;
      } finally {
        source.emit("disposed");
      }
    }

    @Subscription(() => Int)
    async *size(
      @Args("items", { type: () => [Int], defaultValue: [] }) items: number[],
    ) {
      yield { size: items.push(1) };
    }

    @Subscription(() => Int)
    async *interrupted() {
      sourceStarts();
      yield { interrupted: 1 };
      throw new Error("source details");
    }

    @Subscription(() => Int)
    cleanup() {
      const events = on(source, "cleanup");
      const close = events.return?.bind(events);
      events.return = async () => {
        await close?.();
        throw new Error("source cleanup failure");
      };
      return events;
    }

    @Subscription(() => Int, { resolve: ([value]: [number]) => value })
    watch() {
      return on(source, "change");
    }
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          debug: false,
          logger: {
            debug: vi.fn(),
            info: vi.fn(),
            warn: vi.fn(),
            error: logError,
          },
          graphiql: { headers: { "x-label": "</script>" } },
          context: ({ req }: { req: Request }) => ({
            req,
            start: Number(req.headers["x-start"]),
          }),
          plugins: [
            {
              requestDidStart: () =>
                Promise.resolve({
                  willSendResponse: sendResponse,
                  didResolveOperation: ({ operationName }) => {
                    operation(operationName);
                    return Promise.resolve();
                  },
                }),
            },
          ],
        }),
      ],
      providers: [CounterResolver],
    }).compile();
    app = module.createNestApplication({ logger: false });
    app.setGlobalPrefix("api");
    await app.listen(0, "127.0.0.1");
    url = (await app.getUrl()) + "/api/graphql";
  });

  afterAll(async () => {
    await app.close();
  });

  it("serves GraphiQL 6 with the same URL and safely embedded headers", async () => {
    const response = await fetch(url, { headers: { accept: "text/html" } });
    const page = await response.text();
    expect(page).toContain("graphiql@6.");
    expect(page).toContain("graphql@17.");
    expect(page).toContain("graphql-sse");
    expect(page).toContain('"/api/graphql"');
    expect(page).toContain("\\u003c/script>");
  });

  it("runs hooks, guards and filters on an AsyncIterable without a next method", async () => {
    canActivate.mockClear();
    const client = createClient({
      url,
      headers: { "x-start": "2" },
      retryAttempts: 0,
    });
    const events = client.iterate({
      query: "subscription Counter { updated }",
    });
    expect((await events.next()).value).toEqual({ data: { updated: 4 } });
    expect((await events.next()).done).toBe(true);
    expect(operation).toHaveBeenCalledWith("Counter");
    expect(canActivate).toHaveBeenCalledOnce();
  });

  it("isolates mutable default arguments between subscription sources", async () => {
    const client = createClient({ url, retryAttempts: 0 });
    try {
      for (let i = 0; i < 2; i++) {
        const events = client.iterate({ query: "subscription { size }" });
        expect((await events.next()).value).toEqual({ data: { size: 1 } });
        expect((await events.next()).done).toBe(true);
      }
    } finally {
      client.dispose();
    }
  });

  it("masks internal errors and preserves business codes without ending the stream", async () => {
    const client = createClient({ url, retryAttempts: 0 });
    try {
      const events = client.iterate({ query: "subscription { values }" });
      const first = (await events.next()).value;
      expect(first).toMatchObject({
        errors: [
          {
            message: "Internal server error",
            path: ["values"],
            extensions: { code: "INTERNAL_SERVER_ERROR" },
          },
        ],
      });
      expect(JSON.stringify(first)).not.toContain("internal details");
      expect((await events.next()).value).toMatchObject({
        errors: [{ message: "Missing", extensions: { code: "ITEM_MISSING" } }],
      });
      expect((await events.next()).value).toEqual({ data: { values: 3 } });
      expect((await events.next()).done).toBe(true);
    } finally {
      client.dispose();
    }
  });

  it("sends a final error and completes when the source fails, without reconnecting", async () => {
    const client = createClient({
      url,
      retryAttempts: 1,
      retry: () => Promise.resolve(),
    });
    try {
      const events = client.iterate({ query: "subscription { interrupted }" });
      expect((await events.next()).value).toEqual({ data: { interrupted: 1 } });
      const last = (await events.next()).value;
      expect(last).toMatchObject({
        errors: [
          {
            message: "Internal server error",
            extensions: { code: "INTERNAL_SERVER_ERROR" },
          },
        ],
      });
      expect(JSON.stringify(last)).not.toContain("source details");
      expect((await events.next()).done).toBe(true);
      expect(sourceStarts).toHaveBeenCalledOnce();
    } finally {
      client.dispose();
    }
  });

  it("reports validation and guard errors as GraphQL results", async () => {
    const client = createClient({ url, retryAttempts: 0 });
    const invalid = client.iterate({ query: "subscription { unknown }" });
    expect((await invalid.next()).value).toMatchObject({
      errors: [{ extensions: { code: "GRAPHQL_VALIDATION_FAILED" } }],
    });
    const end = vi.fn();
    app.get(ResolverDecoratorHost).setOnRequestEndHook(end);
    canActivate.mockReturnValueOnce(false);
    const denied = client.iterate({ query: "subscription { updated }" });
    expect((await denied.next()).value).toMatchObject({
      errors: [{ extensions: { code: "FORBIDDEN" } }],
    });
    expect(end.mock.calls).toMatchObject([
      [{ errors: [{ extensions: { code: "FORBIDDEN" } }] }],
    ]);
  });

  it("rejects subscriptions over plain HTTP and mutations over SSE", async () => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "subscription { updated }" }),
    });
    expect(response.status).toBe(400);
    const client = createClient({ url, retryAttempts: 0 });
    const events = client.iterate({ query: "mutation { increment }" });
    expect((await events.next()).value).toMatchObject({
      errors: [{ extensions: { code: "BAD_REQUEST" } }],
    });
    expect(mutate).not.toHaveBeenCalled();
  });

  it("negotiates the SSE charset and respects the preferred media type", async () => {
    const post = (accept: string, query: string) =>
      fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-start": "2", accept },
        body: JSON.stringify({ query }),
      });
    const streamed = await post(
      "Text/Event-Stream; charset=UTF-8",
      "subscription { updated }",
    );
    expect(await streamed.text()).toContain('"updated":4');
    const json = await post(
      "application/json, text/event-stream;q=0.1",
      "{ count }",
    );
    expect(await json.json()).toEqual({ data: { count: 0 } });
    const preferred = await post(
      "application/json; charset=utf-8, text/event-stream;q=0.5",
      "{ count }",
    );
    expect(await preferred.json()).toEqual({ data: { count: 0 } });
    const rejected = await post(
      "text/event-stream;q=0",
      "mutation { increment }",
    );
    expect(rejected.status).toBe(406);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("rejects unacceptable response types before executing a mutation", async () => {
    mutate.mockClear();
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "text/plain" },
      body: JSON.stringify({ query: "mutation { increment }" }),
    });
    expect(response.status).toBe(406);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("rejects unsupported methods and media types before calling the resolver", async () => {
    const headers = { accept: "text/event-stream" };
    expect((await fetch(url, { headers })).status).toBe(406);
    expect(
      (
        await fetch(url, {
          headers,
          method: "POST",
          body: "subscription {watch}",
        })
      ).status,
    ).toBe(415);
    expect(source.listenerCount("change")).toBe(0);
  });

  it("closes an opened iterator when an Apollo response hook fails", async () => {
    sendResponse.mockRejectedValueOnce(new Error("response hook failed"));
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "text/event-stream",
      },
      body: JSON.stringify({ query: "subscription { watch }" }),
    });
    expect(response.status).toBe(500);
    expect(source.listenerCount("change")).toBe(0);
  });

  it("logs failed source cleanup when a client disconnects", async () => {
    const client = createClient({ url, retryAttempts: 0 });
    const events = client.iterate({ query: "subscription { cleanup }" });
    try {
      const pending = events.next();
      await vi.waitFor(() => {
        expect(source.listenerCount("cleanup")).toBe(1);
      });
      source.emit("cleanup", { cleanup: 1 });
      await pending;
    } finally {
      client.dispose();
    }
    await vi.waitFor(() => {
      expect(logError).toHaveBeenCalledWith(
        expect.stringContaining("source cleanup failure"),
      );
    });
    expect(source.listenerCount("cleanup")).toBe(0);
  });

  it("discards a late unfiltered event after cancellation", async () => {
    const controller = new AbortController();
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "text/event-stream",
      },
      body: JSON.stringify({ query: "subscription { delayed }" }),
      signal: controller.signal,
    });
    const disposed = once(source, "disposed");
    const closed = once(source, "closed");
    controller.abort();
    await closed;
    source.emit("release");
    await disposed;
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(response.status).toBe(200);
    expect(lateResolve).not.toHaveBeenCalled();
  });

  it("releases the source iterator when the client cancels a subscription", async () => {
    const client = createClient({ url, retryAttempts: 0 });
    const events = client.iterate({ query: "subscription { watch }" });
    const end = vi.fn();
    app.get(ResolverDecoratorHost).setOnRequestEndHook(end);
    try {
      const first = events.next();
      await vi.waitFor(() => {
        expect(source.listenerCount("change")).toBe(1);
      });
      source.emit("change", 3);
      expect((await first).value).toEqual({ data: { watch: 3 } });
      expect(end).not.toHaveBeenCalled();
    } finally {
      client.dispose();
    }
    await vi.waitFor(() => {
      expect(source.listenerCount("change")).toBe(0);
      expect(end).toHaveBeenCalledOnce();
    });
  });
});

it("closes a source that opens after application shutdown", async () => {
  const source = new EventEmitter();
  const started = once(source, "started");
  const opened = once(source, "opened");
  @Resolver()
  class DeferredResolver {
    @Query(() => Int)
    count() {
      return 0;
    }

    @Subscription(() => Int)
    async watch() {
      source.emit("started");
      await once(source, "release");
      const stream = on(source, "change");
      source.emit("opened");
      return stream;
    }
  }
  const module = await Test.createTestingModule({
    imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
    providers: [DeferredResolver],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  await app.listen(0, "127.0.0.1");
  const response = fetch((await app.getUrl()) + "/graphql", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "text/event-stream",
    },
    body: JSON.stringify({ query: "subscription { watch }" }),
  });
  await started;
  await app.close();
  source.emit("release");
  await opened;
  await (await response).text();
  await vi.waitFor(() => {
    expect(source.listenerCount("change")).toBe(0);
  });
});
