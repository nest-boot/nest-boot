import { EventEmitter, once } from "node:events";
import { setImmediate } from "node:timers/promises";

import { Test } from "@nestjs/testing";

import {
  Field,
  GraphQLModule,
  Int,
  ObjectType,
  Query,
  Resolver,
  setExecutionHooks,
  Subscription,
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
