import { EventEmitter, once } from "node:events";
import { setImmediate } from "node:timers/promises";

import { MapperKind, mapSchema } from "@graphql-tools/utils";
import { Test } from "@nestjs/testing";
import { GraphQLError } from "graphql";

import {
  Field,
  GraphQLModule,
  Int,
  ObjectType,
  Query,
  Resolver,
  setExecutionHooks,
  Subscription,
  withFieldArgsTransform,
} from "../../src/index.js";

it.each(["start", "parent", "field"])(
  "skips a pending child field when execution stops at %s",
  async (phase) => {
    const gate = new EventEmitter();
    const pause = async (step: string) => {
      if (step === phase) {
        gate.emit("paused");
        await once(gate, "release");
      }
    };
    const child = vi.fn(() => 1);
    @ObjectType()
    class Change {
      @Field(() => Int, { nullable: true })
      get value() {
        return child();
      }
    }

    @Resolver()
    class Feed {
      @Query(() => Int)
      count() {
        return 0;
      }

      @Subscription(() => Change, {
        resolve: async () => {
          await pause("parent");
          return new Change();
        },
      })
      async *changed() {
        try {
          yield 1;
        } finally {
          gate.emit("disposed");
        }
      }
    }

    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          plugins: [
            {
              onSubscribe({ context }) {
                setExecutionHooks(context, {
                  onEvent: () => pause("start"),
                  onField: (info) =>
                    phase === "field" && info.fieldName === "value"
                      ? false
                      : { complete: () => undefined },
                });
              },
            },
          ],
        }),
      ],
      providers: [Feed],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    const controller = new AbortController();
    try {
      await app.listen(0, "127.0.0.1");
      const paused = once(gate, "paused");
      const disposed = once(gate, "disposed");
      const response = await fetch((await app.getUrl()) + "/graphql", {
        method: "POST",
        headers: {
          accept: "text/event-stream",
          "content-type": "application/json",
        },
        body: JSON.stringify({ query: "subscription { changed { value } }" }),
        signal: controller.signal,
      });
      if (phase === "field") {
        const stream = await response.text();
        expect(stream).toContain('"value":null');
      } else {
        await response.body?.getReader().read();
        await paused;
        controller.abort();
        await disposed;
        gate.emit("release");
        await setImmediate();
      }
      expect(child).not.toHaveBeenCalled();
    } finally {
      controller.abort();
      gate.emit("release");
      await app.close();
    }
  },
);

it("waits for all transforms of a rejected event before pulling the next event", async () => {
  const order: string[] = [];
  const resolve = vi.fn(() => ({ value: 42 }));
  const prepare = vi.fn(async (args: Record<string, unknown>) => args);
  prepare.mockRejectedValueOnce(
    new GraphQLError("Invalid argument", {
      extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
    }),
  );
  prepare.mockImplementationOnce(async (args) => {
    await setImmediate();
    order.push("sibling finished");
    return args;
  });

  @ObjectType()
  class Change {
    @Field(() => Int)
    value!: number;
  }

  @Resolver()
  class Feed {
    @Query(() => Int)
    count() {
      return 0;
    }

    @Subscription(() => Change, { resolve })
    async *changed() {
      yield 1;
      order.push("next event");
      yield 2;
    }
  }

  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        transformSchema: (schema) =>
          mapSchema(schema, {
            [MapperKind.OBJECT_FIELD]: (field, name) =>
              name === "value"
                ? withFieldArgsTransform(field, prepare)
                : undefined,
          }),
      }),
    ],
    providers: [Feed],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.listen(0, "127.0.0.1");
    const response = await fetch((await app.getUrl()) + "/graphql", {
      method: "POST",
      headers: {
        accept: "text/event-stream",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        query: "subscription { changed { value other: value } }",
      }),
    });
    expect(response.status).toBe(200);
    const events = (await response.text())
      .split("\n")
      .filter((line) => line.startsWith("data: {"))
      .map((line) => JSON.parse(line.slice(6)) as unknown);
    expect(order).toEqual(["sibling finished", "next event"]);
    expect(events).toMatchObject([
      {
        errors: [{ path: ["changed"], extensions: { code: "BAD_USER_INPUT" } }],
      },
      { data: { changed: { value: 42, other: 42 } } },
    ]);
    expect(prepare).toHaveBeenCalledTimes(4);
    expect(resolve).toHaveBeenCalledOnce();
  } finally {
    await app.close();
  }
});
