import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { nestBoot } from "@nest-boot/vite";
import { createServer } from "vite";

import { tanstackStart } from "../../src/index.js";
import { createViteProject } from "../fixtures/vite-project.fixture.js";

it("reloads the Start handler independently of Nest and keeps backend routes first", async () => {
  const { root, directory } = await createViteProject();
  const writePage = (page: string) =>
    writeFile(
      join(directory, "server.ts"),
      `export default { fetch: () => new Response("${page}") };`,
    );
  await writePage("before");
  await mkdir(join(root, "src"));
  const writeMain = (route: string) =>
    writeFile(
      join(root, "src/main.ts"),
      `
    import { NestFactory } from "@nestjs/core";
    import { randomUUID } from "node:crypto";
    export async function createApp() {
      const app = await NestFactory.create(class AppModule {}, { logger: false, abortOnError: false });
      const id = randomUUID();
      app.getHttpAdapter().get("/${route}", (req, res) => res.send(id));
      return app;
    }
  `,
    );
  await writeMain("api");
  const server = await createServer({
    root,
    configFile: false,
    plugins: [nestBoot(), tanstackStart()],
    server: { host: "127.0.0.1", port: 0 },
    optimizeDeps: { noDiscovery: true },
    logLevel: "error",
  });
  try {
    await server.listen();
    const url = server.resolvedUrls?.local[0];
    assert(url);
    const read = async (path = "") => await (await fetch(url + path)).text();
    const id = await read("api");
    expect(id).toMatch(/^[a-f0-9-]{36}$/);
    expect(await read()).toBe("before");
    await writePage("after");
    await expect.poll(() => read(), { timeout: 5000 }).toBe("after");
    expect(await read("api")).toBe(id);

    await writeMain("renamed");
    await expect.poll(() => read("api"), { timeout: 5000 }).toBe("after");
    expect(await read("renamed")).toMatch(/^[a-f0-9-]{36}$/);
  } finally {
    await server.close();
  }
});
