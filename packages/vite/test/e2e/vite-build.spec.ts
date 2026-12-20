import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { createBuilder } from "vite";

import { nestBoot } from "../../src/index.js";
import { createViteProject } from "../fixtures/vite-project.fixture.js";

it.each([true, false])(
  "builds and runs a backend without a web entry (CLI: %s)",
  async (cli) => {
    const root = await createViteProject();
    await mkdir(join(root, "src"));
    await writeFile(
      join(root, "src/main.ts"),
      `
    import { NestFactory } from "@nestjs/core";
    export async function createApp() {
      const app = await NestFactory.create(class AppModule {}, { logger: false, abortOnError: false });
      app.getHttpAdapter().get("/", (req, res) => res.send("ready"));
      const server = app.getHttpServer();
      server.once("listening", async () => {
        const url = "http://127.0.0.1:" + server.address().port;
        console.log(await (await fetch(url)).text());
        await app.close();
      });
      return app;
    }
  `,
    );
    if (cli) {
      await writeFile(join(root, "src/cli.ts"), 'console.log("cli");');
    }
    const builder = await createBuilder({
      root,
      configFile: false,
      plugins: [nestBoot()],
      logLevel: "silent",
    });
    await builder.buildApp();
    const run = async (file: string) =>
      (
        await promisify(execFile)(process.execPath, ["dist/" + file], {
          cwd: root,
          timeout: 10000,
          env: { ...process.env, PORT: "0", HOST: "127.0.0.1" },
        })
      ).stdout.trim();
    expect(await run("server.js")).toBe("ready");
    expect(existsSync(join(root, "dist/cli.js"))).toBe(cli);
    if (cli) {
      expect(await run("cli.js")).toBe("cli");
    }
  },
);
