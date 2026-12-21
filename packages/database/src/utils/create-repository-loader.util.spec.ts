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
