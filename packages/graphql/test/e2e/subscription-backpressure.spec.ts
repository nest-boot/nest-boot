import { setImmediate } from "node:timers/promises";

import { Test } from "@nestjs/testing";
import type { Request, Response } from "express";

import {
  GraphQLModule,
  Int,
  Query,
  Resolver,
  Subscription,
} from "../../src/index.js";

it.each(["resume", "disconnect"])(
  "bounds event execution while the SSE writer waits for drain (%s)",
  async (action) => {
    const total = 64;
    const payload = "x".repeat(16384);
    const closed = vi.fn();
    let pulled = 0;
    let resolved = 0;

    @Resolver()
    class Events {
      @Query(() => Int)
      count() {
        return pulled;
      }

      @Subscription(() => String, {
        resolve: (id: number) => {
          resolved++;
          return String(id) + payload;
        },
      })
      async *values() {
        try {
          while (pulled < total) {
            yield ++pulled;
          }
        } finally {
          closed();
        }
      }
    }

    const module = await Test.createTestingModule({
      imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
      providers: [Events],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    let resume: (() => void) | undefined;
    app.use((_req: Request, res: Response, next: () => void) => {
      const write = res.write.bind(res);
      // Report a full writer on the first frame. Hold the callback as well
      // so this also exercises adapters waiting for write completion.
      res.write = (chunk: Uint8Array, ...rest: unknown[]) => {
        res.write = write;
        write(chunk);
        resume = () => {
          const callback = rest.at(-1);
          if (typeof callback === "function") {
            callback();
          }
          res.emit("drain");
        };
        return false;
      };
      next();
    });
    await app.listen(0, "127.0.0.1");
    const controller = new AbortController();
    try {
      const response = await fetch((await app.getUrl()) + "/graphql", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "text/event-stream",
        },
        signal: controller.signal,
        body: JSON.stringify({ query: "subscription { values }" }),
      });
      await setImmediate();
      const stalled = pulled;
      expect(stalled).toBeGreaterThan(0);
      expect(stalled).toBeLessThan(total);
      await setImmediate();
      expect(pulled).toBe(stalled);
      expect(resolved).toBe(stalled);
      if (action === "resume") {
        assert(resume);
        resume();
        const body = await response.text();
        const ids = Array.from(body.matchAll(/"values":"(\d+)x/g), (m) =>
          Number(m[1]),
        );
        expect(ids).toEqual(Array.from({ length: total }, (_, i) => i + 1));
        expect(body).toContain("event: complete");
        expect(resolved).toBe(total);
      } else {
        controller.abort();
        await vi.waitFor(() => {
          expect(closed).toHaveBeenCalledOnce();
        });
        expect(pulled).toBe(stalled);
        expect(resolved).toBe(stalled);
      }
      expect(closed).toHaveBeenCalledOnce();
    } finally {
      controller.abort();
      await app.close();
    }
  },
);
