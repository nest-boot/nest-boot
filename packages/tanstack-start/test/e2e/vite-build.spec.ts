import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { createBuilder } from "vite";

import { nestBoot } from "../../src/index.js";
import { createViteProject } from "../fixtures/vite-project.fixture.js";

it.each([
  { clientDirectory: undefined, expected: "asset" },
  { clientDirectory: false as const, expected: "start" },
])(
  "runs the generated Node entry with clientDirectory=$clientDirectory",
  async ({ clientDirectory, expected }) => {
    const { root, directory } = await createViteProject();
    await writeFile(
      join(directory, "custom.ts"),
      'export default { fetch: () => new Response("start") };',
    );
    await writeFile(
      join(root, "http.ts"),
      `import { NestFactory } from "@nestjs/core";

      export function createApp() {
        return NestFactory.create(class AppModule {}, { logger: false, abortOnError: false });
      }

      export async function listen(app) {
        await app.listen(0, "127.0.0.1");
        try {
          const url = await app.getUrl();
          for (const path of ["/probe.txt", "/"]) {
            const response = await fetch(url + path);
            console.log(await response.text());
          }
        } finally {
          await app.close();
        }
      }`,
    );
    const builder = await createBuilder({
      root,
      configFile: false,
      logLevel: "silent",
      plugins: nestBoot({
        entry: "http.ts",
        server: { entry: "custom.ts" },
        clientDirectory,
      }),
    });
    await builder.build(builder.environments.ssr);
    await mkdir(join(root, "dist/client"), { recursive: true });
    await writeFile(join(root, "dist/client/probe.txt"), "asset");

    const { stdout } = await promisify(execFile)(
      process.execPath,
      ["dist/server/server.js"],
      { cwd: root, timeout: 10_000 },
    );
    expect(stdout.trim().split("\n")).toEqual([expected, "start"]);
  },
);
