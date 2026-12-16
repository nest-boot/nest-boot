import { globSync } from "node:fs";
import { relative, resolve } from "node:path";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import {
  normalizePath,
  type Plugin,
  type PluginOption,
  type UserConfig,
} from "vite";

import type { NestBootOptions } from "../types/nest-boot-options.type.js";

const runtimeId = "@nest-boot/tanstack-start/runtime";
const serverId = "virtual:nest-boot/server";
const resolvedId = "\0" + serverId;

/**
 * Collects CLI and database entries relative to the Vite project root.
 * @param config - The project's Vite configuration.
 * @returns A server build environment when the project has optional entries.
 */
function cliEnvironment(config: UserConfig): UserConfig["environments"] {
  const src = resolve(config.root ?? ".", "src");
  const files = globSync(["cli.ts", "database/**/*.ts"], {
    cwd: src,
    exclude: ["**/*.d.ts", "**/*.spec.ts", "**/*.spec-d.ts"],
  });
  if (!files.length) {
    return;
  }

  return {
    nestBootCli: {
      consumer: "server",
      resolve: { external: true },
      build: {
        ssr: true,
        sourcemap: config.environments?.ssr?.build?.sourcemap,
        copyPublicDir: false,
        rolldownOptions: {
          input: Object.fromEntries(
            files.map((file) => [
              normalizePath(file).replace(/\.ts$/, ""),
              normalizePath(resolve(src, file)),
            ]),
          ),
          output: { entryFileNames: "[name].js" },
        },
      },
    },
  };
}

/**
 * Runs Nest behind Vite in development and builds a standalone Node server.
 * @param options - TanStack Start options and the Nest HTTP entry.
 * @returns The Start plugins followed by the Nest HTTP integration.
 */
export function nestBoot(options: NestBootOptions = {}): PluginOption[] {
  const {
    entry = "src/main.ts",
    srcDirectory = "web",
    clientDirectory,
    ...start
  } = options;
  let main: string;
  let clientOutput: string;
  // On restart Vite configures the replacement before closing the previous server.
  const shutdowns: (() => Promise<void>)[] = [];
  const nest: Plugin = {
    name: "nest-boot:tanstack-start",
    config(config, { command }) {
      return {
        resolve: { tsconfigPaths: config.resolve?.tsconfigPaths ?? true },
        ssr: {
          external:
            config.ssr?.external === true
              ? true
              : ["@nest-boot/request-context", runtimeId],
        },
        environments:
          command === "build"
            ? {
                ...cliEnvironment(config),
                ssr: { build: { rolldownOptions: { input: serverId } } },
              }
            : undefined,
      };
    },
    buildApp: {
      // Build the parent output before Start writes client/ and server/.
      order: "pre",
      async handler(builder) {
        if ("nestBootCli" in builder.environments) {
          await builder.build(builder.environments.nestBootCli);
        }
      },
    },
    configResolved(config) {
      main = normalizePath(resolve(config.root, entry));
      const { client, ssr } = config.environments;
      clientOutput = normalizePath(
        relative(
          resolve(config.root, ssr.build.outDir),
          resolve(config.root, client.build.outDir),
        ),
      );
    },
    resolveId(id) {
      if (id === serverId) {
        return resolvedId;
      }
    },
    load(id) {
      if (id !== resolvedId) {
        return;
      }
      // Use Start's resolved alias so custom server entries still work.
      return `
        import { resolve } from "node:path";
        import handler from "virtual:tanstack-start-server-entry";
        export default handler;
        if (import.meta.main) {
          const { configureStart } = await import(${JSON.stringify(runtimeId)});
          const { createApp, listen } = await import(${JSON.stringify(main)});
          const app = await createApp();
          const assets = ${JSON.stringify(clientDirectory)} ?? resolve(import.meta.dirname, ${JSON.stringify(clientOutput)});
          configureStart(app, handler, assets);
          await listen(app);
        }
      `;
    },
    async configureServer(server) {
      const { configureDevServer } =
        await import("./configure-dev-server.util.js");
      const dev = configureDevServer(server, main);
      shutdowns.push(dev.close);
      return dev.install;
    },
    async closeServer() {
      await shutdowns.shift()?.();
    },
  };

  return [
    ...tanstackStart({
      ...start,
      srcDirectory,
      vite: { ...start.vite, installDevServerMiddleware: false },
    }),
    nest,
  ];
}
