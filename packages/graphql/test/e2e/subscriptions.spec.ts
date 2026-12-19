import { EventEmitter, on, once } from "node:events";

import {
  type INestApplication,
  Logger,
  NotFoundException,
  UseGuards,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Request } from "express";
import { getOperationAST } from "graphql";
import { createClient } from "graphql-sse";
import { renderGraphiQL } from "graphql-yoga";

import {
  Args,
  Context,
  GraphQLModule,
  Int,
  Mutation,
  Query,
  Resolver,
  Subscription,
} from "../../src/index.js";

describe("GraphQL over SSE", () => {
  const source = new EventEmitter();
  const sourceStarts = vi.fn();
  const lateResolve = vi.fn(() => 1);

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

  const graphiql = {
    title: "Counter API",
    defaultHeaders: JSON.stringify({ "x-start": "2" }),
    additionalHeaders: { "x-client": "editor" },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          debug: false,
          graphiql,
          context: ({ req }: { req: Request }) => ({
            req,
            start: Number(req.headers["x-start"]),
          }),
          plugins: [
            {
              onExecutionResult: sendResponse,
              onSubscribe({ args }) {
                operation(
                  getOperationAST(args.document, args.operationName)?.name
                    ?.value,
                );
              },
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

  it("serves Yoga GraphiQL with configured headers on the prefixed endpoint", async () => {
    const response = await fetch(url, { headers: { accept: "text/html" } });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(renderGraphiQL(graphiql));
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
    canActivate.mockReturnValueOnce(false);
    const denied = client.iterate({ query: "subscription { updated }" });
    expect((await denied.next()).value).toMatchObject({
      errors: [{ extensions: { code: "FORBIDDEN" } }],
    });
  });

  it("leaves GET mutation rejection to Yoga", async () => {
    const response = await fetch(
      url + "?query=" + encodeURIComponent("mutation { increment }"),
    );
    expect(response.status).toBe(405);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("forwards request headers to subscriptions started with a GraphiQL GET", async () => {
    const response = await fetch(
      url + "?query=" + encodeURIComponent("subscription { updated }"),
      {
        headers: { accept: "text/event-stream", "x-start": "3" },
      },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/event-stream/);
    const stream = await response.text();
    expect(stream).toContain('"updated":6');
    expect(stream).toContain("event: complete");
  });

  it("closes an opened iterator when a Yoga result hook fails", async () => {
    sendResponse.mockRejectedValueOnce(new Error("response hook failed"));
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "text/event-stream",
      },
      body: JSON.stringify({ query: "subscription { watch }" }),
    });
    expect(await response.text()).toContain("Internal server error");
    expect(source.listenerCount("change")).toBe(0);
  });

  it("logs failed source cleanup when a client disconnects", async () => {
    const logError = vi
      .spyOn(Logger, "error")
      .mockImplementation(() => undefined);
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
        "GraphQL",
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
    try {
      const first = events.next();
      await vi.waitFor(() => {
        expect(source.listenerCount("change")).toBe(1);
      });
      source.emit("change", 3);
      expect((await first).value).toEqual({ data: { watch: 3 } });
    } finally {
      client.dispose();
    }
    await vi.waitFor(() => {
      expect(source.listenerCount("change")).toBe(0);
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

it("refuses a subscription still building its context when Yoga shuts down", async () => {
  const gate = new EventEmitter();
  const preparing = once(gate, "preparing");
  const disposed = once(gate, "disposed");
  const open = vi.fn();

  @Resolver()
  class Stream {
    @Query(() => Int)
    count() {
      return 0;
    }

    @Subscription(() => Int)
    watch() {
      open();
      return on(gate, "change");
    }
  }

  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        context: async () => {
          gate.emit("preparing");
          await once(gate, "release");
          return {};
        },
        plugins: [
          {
            onDispose() {
              gate.emit("disposed");
            },
          },
        ],
      }),
    ],
    providers: [Stream],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  await app.listen(0, "127.0.0.1");
  const controller = new AbortController();
  const response = fetch((await app.getUrl()) + "/graphql", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "text/event-stream",
      connection: "close",
    },
    body: JSON.stringify({ query: "subscription { watch }" }),
    signal: controller.signal,
  });
  await preparing;
  const closing = app.close();
  try {
    await disposed;
    gate.emit("release");
    const result = await response;
    expect(open).not.toHaveBeenCalled();
    expect(result.status).toBe(503);
    expect(await result.text()).toContain("SERVICE_UNAVAILABLE");
  } finally {
    controller.abort();
    await closing;
  }
});
