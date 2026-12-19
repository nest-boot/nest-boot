import * as fc from "fast-check";
import { GraphQLError } from "graphql";

import { createAsyncIterator } from "./create-async-iterator.util.js";

it("propagates the original error returned by a Nest subscription exception filter", async () => {
  const failure = new GraphQLError("Denied");
  await expect(createAsyncIterator(Promise.resolve(failure))).rejects.toBe(
    failure,
  );
});

it("delivers only events accepted before cancellation and closes the source once", async () => {
  await fc.assert(
    fc.property(fc.scheduler(), async (scheduler) => {
      const order: string[] = [];
      const ready = async (step: string) => {
        await scheduler.schedule(Promise.resolve(), step);
        order.push(step);
      };
      const close = vi.fn(async () => ({
        done: true as const,
        value: undefined,
      }));
      const source = {
        [Symbol.asyncIterator]() {
          return {
            async next() {
              if (order.length) {
                throw new Error("Read beyond the single pending event");
              }
              await ready("read");
              return { done: false as const, value: 42 };
            },
            return: close,
          };
        },
      };
      const events = await createAsyncIterator(
        Promise.resolve(source),
        async () => {
          await ready("accept");
          return true;
        },
      );
      const pending = events.next();
      const cancel = ready("cancel").then(async () => {
        expect(await events.return?.()).toMatchObject({ done: true });
        await events.return?.();
      });
      const [event] = await scheduler.waitFor(Promise.all([pending, cancel]));
      expect(order).toContain("read");
      expect(order.includes("accept")).toBe(order[0] === "read");
      const accepted = order.indexOf("accept") === 1;
      expect(event).toEqual(
        accepted
          ? { done: false, value: 42 }
          : { done: true, value: undefined },
      );
      expect(close).toHaveBeenCalledOnce();
      expect((await events.next()).done).toBe(true);
    }),
    {
      // Read, cancel, then complete the pending filter.
      examples: [[fc.schedulerFor([1, 2, 3])]],
    },
  );
});
