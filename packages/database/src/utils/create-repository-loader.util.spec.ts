import type { SqlEntityManager } from "@mikro-orm/sql";
import DataLoader from "dataloader";

import { createRepositoryLoader } from "./create-repository-loader.util.js";

describe("createRepositoryLoader", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shares a loader only until dispatch, even when the manager stays alive", async () => {
    const em = {
      schema: "public",
      getContext: () => em,
      getSessionContext: () => undefined,
    } as unknown as SqlEntityManager;
    const calls = vi.spyOn(DataLoader.prototype, "load");
    const load = createRepositoryLoader<string, string>(
      async (_em, keys) => keys,
    );

    await Promise.all([load(em, "a"), load(em, "b")]);
    await load(em, "c");

    const [first, second, next] = calls.mock.contexts;
    expect(second).toBe(first);
    expect(next).not.toBe(first);
  });

  it("starts a fresh batch after a failed lookup on a long-lived manager", async () => {
    const em = {
      getContext: () => em,
      getSessionContext: () => undefined,
      config: { getSchema: () => "public" },
    } as unknown as SqlEntityManager;
    const failure = new Error("read failed");
    const batch = vi
      .fn()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(["ok"]);
    const load = createRepositoryLoader<string, string>(batch);
    const calls = vi.spyOn(DataLoader.prototype, "load");

    await expect(load(em, "key", "*")).rejects.toBe(failure);
    await expect(load(em, "key", "*")).resolves.toBe("ok");
    expect(batch).toHaveBeenCalledTimes(2);
    expect(batch).toHaveBeenLastCalledWith(em, ["key"], "public");
    expect(calls.mock.contexts[1]).not.toBe(calls.mock.contexts[0]);
  });

  it("keeps a newer schema's queued loader when an older batch dispatches", async () => {
    const em = {
      schema: "public",
      getContext: () => em,
      getSessionContext: () => undefined,
    } as unknown as SqlEntityManager;
    const batches: (readonly string[])[] = [];
    let extra: Promise<string> | undefined;
    const load = createRepositoryLoader<string, string>(
      async (_em, keys, schema) => {
        batches.push(keys);
        if (schema === "public") {
          extra = load(em, "c");
        }
        return keys;
      },
    );
    const first = load(em, "a");
    em.schema = "tenant";
    await Promise.all([first, load(em, "b")]);
    await expect(extra).resolves.toBe("c");
    expect(batches).toEqual([["a"], ["b", "c"]]);
  });
});
