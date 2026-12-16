import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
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

it.each([
  { cli: true, database: true },
  { cli: true, database: false },
  { cli: false, database: true },
  { cli: false, database: false },
])(
  "discovers optional entries (cli=$cli, database=$database)",
  async ({ cli, database }) => {
    const { root, directory } = await createViteProject();
    const src = join(root, "src");
    const output = join(root, "build");
    await mkdir(join(src, "database/seeders/nested"), { recursive: true });
    await writeFile(join(directory, "client.ts"), 'console.log("client");');
    await writeFile(
      join(directory, "server.ts"),
      'export default { fetch: () => new Response("start") };',
    );
    await writeFile(
      join(src, "main.ts"),
      "export function createApp() {} export function listen() {}",
    );
    await writeFile(join(src, "database/test.spec.ts"), "throw new Error();");
    await writeFile(join(src, "database/test.spec-d.ts"), "export {};");
    await writeFile(
      join(src, "database/types.d.ts"),
      "export type ID = string;",
    );
    if (cli) {
      await writeFile(join(src, "cli.ts"), 'console.log("cli");');
    }
    if (database) {
      await writeFile(
        join(src, "database/value.ts"),
        'export const label: string = "seed";',
      );
      await writeFile(
        join(src, "database/seeders/nested/value.ts"),
        `import { label } from "../../value.js";
        import { Injectable } from "@nestjs/common";
        console.log(label, typeof Injectable);`,
      );
    }
    const builder = await createBuilder({
      root,
      configFile: false,
      logLevel: "silent",
      build: { outDir: "build" },
      plugins: nestBoot({ client: { entry: "client.ts" } }),
    });
    await builder.buildApp();
    expect(existsSync(join(output, "server/server.js"))).toBe(true);
    expect(existsSync(join(output, "client/assets"))).toBe(true);
    expect(existsSync(join(output, "cli.js"))).toBe(cli);
    expect(existsSync(join(output, "database"))).toBe(database);
    const run = async (file: string) => {
      const { stdout } = await promisify(execFile)(process.execPath, [file], {
        cwd: output,
      });
      return stdout.trim();
    };
    if (cli) {
      expect(await run("cli.js")).toBe("cli");
    }
    if (database) {
      const entry = "database/seeders/nested/value.js";
      expect(await readFile(join(output, entry), "utf8")).toContain(
        "@nestjs/common",
      );
      expect(await run(entry)).toBe("seed function");
      expect((await readdir(join(output, "database"))).sort()).toEqual([
        "seeders",
        "value.js",
      ]);
    }
  },
);
