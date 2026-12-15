import { loadServerEntry } from "./load-server-entry.util.js";

it("rejects an invalid server entry before serving requests", async () => {
  await expect(loadServerEntry({ fetch: null } as never)).rejects.toThrow(
    "fetch()",
  );
});
