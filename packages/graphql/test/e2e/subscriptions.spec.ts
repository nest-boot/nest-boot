import { EventEmitter, on } from "node:events";

import { type INestApplication, UseGuards } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Request } from "express";
import { createClient } from "graphql-sse";

import {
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
    async *updated(@Context("start") start: number) {
      yield 1;
      yield start;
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
          graphiql: { headers: { "x-label": "</script>" } },
          context: ({ req }: { req: Request }) => ({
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
    expect(page).toContain("graphql-sse");
    expect(page).toContain('"/api/graphql"');
    expect(page).toContain("\\u003c/script>");
  });

  it("runs Apollo hooks, Nest guards and filters with the HTTP context", async () => {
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
