import { EventEmitter, on } from "node:events";

import { Inject, Injectable, Scope } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { createClient } from "graphql-sse";

import {
  CONTEXT,
  GraphQLModule,
  Int,
  Query,
  Resolver,
  Subscription,
} from "../../src/index.js";

it.each([Scope.REQUEST, Scope.TRANSIENT])(
  "shares one resolver across the events of each subscription (scope %i)",
  async (scope) => {
    const source = new EventEmitter();
    let instances = 0;
    const filters: number[] = [];

    @Injectable({ scope })
    @Resolver()
    class Updates {
      readonly id = ++instances;
      private active = false;

      @Query(() => Int)
      count() {
        return instances;
      }

      @Subscription(() => Int, {
        filter(this: Updates) {
          filters.push(this.active ? this.id : 0);
          return true;
        },
        resolve(this: Updates) {
          return this.id;
        },
      })
      updates() {
        this.active = true;
        return on(source, "update");
      }
    }

    const module = await Test.createTestingModule({
      imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
      providers: [Updates],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    await app.listen(0, "127.0.0.1");
    const client = createClient({
      url: (await app.getUrl()) + "/graphql",
      retryAttempts: 0,
    });
    try {
      const subscribe = () =>
        client.iterate({ query: "subscription { updates }" });
      const streams = [subscribe(), subscribe()];
      const next = () =>
        Promise.all(streams.map(async (stream) => (await stream.next()).value));
      const first = next();
      await vi.waitFor(() => {
        expect(source.listenerCount("update")).toBe(2);
      });
      source.emit("update");
      const received = await first;
      expect(received).toEqual(
        expect.arrayContaining([
          { data: { updates: 1 } },
          { data: { updates: 2 } },
        ]),
      );
      source.emit("update");
      expect(await next()).toEqual(received);
      expect(filters.sort()).toEqual([1, 1, 2, 2]);
      expect(instances).toBe(2);
    } finally {
      client.dispose();
      await app.close();
      expect(source.listenerCount("update")).toBe(0);
    }
  },
);

it("binds request-scoped dependencies to the right subscription", async () => {
  @Resolver()
  class Notifications {
    constructor(
      @Inject(CONTEXT)
      private readonly context: { req: { headers: Record<string, string> } },
    ) {}

    @Query(() => String)
    status() {
      return "ok";
    }

    @Subscription(() => String, {
      resolve(this: Notifications) {
        return this.context.req.headers["x-request-id"];
      },
    })
    async *notification() {
      yield 1;
      yield 2;
    }
  }
  const module = await Test.createTestingModule({
    imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
    providers: [Notifications],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  await app.listen(0, "127.0.0.1");
  const url = (await app.getUrl()) + "/graphql";
  try {
    await Promise.all(
      ["one", "two"].map(async (id) => {
        const client = createClient({
          url,
          headers: { "x-request-id": id },
          retryAttempts: 0,
        });
        try {
          const stream = client.iterate({
            query: "subscription {notification}",
          });
          const expected = { data: { notification: id } };
          expect((await stream.next()).value).toEqual(expected);
          expect((await stream.next()).value).toEqual(expected);
        } finally {
          client.dispose();
        }
      }),
    );
  } finally {
    await app.close();
  }
});
