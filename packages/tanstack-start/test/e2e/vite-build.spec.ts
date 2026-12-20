import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { nestBoot } from "@nest-boot/vite";
import { createBuilder } from "vite";

import { tanstackStart } from "../../src/index.js";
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

      export async function createApp() {
        const app = await NestFactory.create(class AppModule {}, { logger: false, abortOnError: false });
        const server = app.getHttpServer();
        server.once("listening", async () => {
          try {
            const url = "http://127.0.0.1:" + server.address().port;
            for (const path of ["/probe.txt", "/"]) {
              const response = await fetch(url + path);
              console.log(await response.text());
            }
          } finally {
            await app.close();
          }
        });
        return app;
      }`,
    );
    const builder = await createBuilder({
      root,
      configFile: false,
      logLevel: "silent",
      plugins: [
        nestBoot({ entry: "http.ts" }),
        tanstackStart({
          server: { entry: "custom.ts" },
          clientDirectory,
        }),
      ],
    });
    await builder.build(builder.environments.ssr);
    await mkdir(join(root, "dist/client"), { recursive: true });
    await writeFile(join(root, "dist/client/probe.txt"), "asset");

    const { stdout } = await promisify(execFile)(
      process.execPath,
      ["dist/server/server.js"],
      {
        cwd: root,
        timeout: 10_000,
        env: { ...process.env, PORT: "0", HOST: "127.0.0.1" },
      },
    );
    expect(stdout.trim().split("\n")).toEqual([expected, "start"]);
  },
);

it.each([false, true])(
  "only builds database files imported by the optional CLI (cli=%s)",
  async (cli) => {
    const { root, directory } = await createViteProject();
    const src = join(root, "src");
    const output = join(root, "build");
    await mkdir(join(src, "database/migrations"), { recursive: true });
    await writeFile(join(directory, "client.ts"), 'console.log("client");');
    await writeFile(
      join(directory, "server.ts"),
      'export default { fetch: () => new Response("start") };',
    );
    await writeFile(join(src, "main.ts"), "export function createApp() {}");
    await writeFile(
      join(src, "database/unused.ts"),
      'throw new Error("unused");',
    );
    await writeFile(
      join(src, "database/migrations/index.ts"),
      `import { Injectable } from "@nestjs/common";
      export const marker = typeof Injectable;`,
    );
    if (cli) {
      await writeFile(
        join(src, "cli.ts"),
        `
        import { marker } from "./database/migrations/index.js";
        console.log(marker);
      `,
      );
    }
    const builder = await createBuilder({
      root,
      configFile: false,
      logLevel: "silent",
      build: { outDir: "build" },
      plugins: [nestBoot(), tanstackStart({ client: { entry: "client.ts" } })],
    });
    await builder.buildApp();
    expect(existsSync(join(output, "server/server.js"))).toBe(true);
    expect(existsSync(join(output, "client/assets"))).toBe(true);
    expect(existsSync(join(output, "cli.js"))).toBe(cli);
    expect(existsSync(join(output, "database"))).toBe(false);
    if (cli) {
      expect(await readFile(join(output, "cli.js"), "utf8")).toContain(
        "@nestjs/common",
      );
      const { stdout } = await promisify(execFile)(
        process.execPath,
        ["cli.js"],
        { cwd: output },
      );
      expect(stdout.trim()).toBe("function");
    }
  },
);
