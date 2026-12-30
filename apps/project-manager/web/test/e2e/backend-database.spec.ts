import { expect, test } from "@playwright/test";
import {
  createDatabase,
  databaseName,
  databaseUrl,
  dropDatabase,
  withPgClient,
} from "./utils/e2e-database.ts";

test("shutdown during provisioning removes only the worker's temporary database", async () => {
  // The launcher and Playwright worker run in different processes.
  expect(new URL(databaseUrl).pathname).toBe("/" + databaseName);
  try {
    await dropDatabase();
    await Promise.all([createDatabase(), dropDatabase()]);
    await expect(
      withPgClient(databaseUrl, async (client) => client.query("select 1")),
    ).rejects.toMatchObject({ code: "3D000" });
  } finally {
    await dropDatabase();
  }
});
