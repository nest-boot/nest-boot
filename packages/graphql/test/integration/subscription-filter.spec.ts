import { EventEmitter, on, once } from "node:events";

import { createAsyncIterator } from "../../vendor/graphql/utils/async-iterator.util.js";

it("discards a pending event when the subscription closes during filtering", async () => {
  const source = new EventEmitter();
  const started = once(source, "filtering");
  const events = await createAsyncIterator(
    Promise.resolve(on(source, "update")),
    async () => {
      source.emit("filtering");
      await once(source, "release");
      return true;
    },
  );
  const event = events.next();
  source.emit("update");
  await started;
  await events.return?.();
  source.emit("release");
  expect((await event).done).toBe(true);
  expect(source.listenerCount("update")).toBe(0);
});
