import { relative, resolve } from "node:path";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { normalizePath, type Plugin, type PluginOption } from "vite";

import type { NestBootOptions } from "../types/nest-boot-options.type.js";

const serverId = "virtual:nest-boot/server";
const resolvedId = "\0" + serverId;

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
  const nest: Plugin = {
    name: "nest-boot:tanstack-start",
    config(config, { command }) {
      return {
        resolve: { tsconfigPaths: config.resolve?.tsconfigPaths ?? true },
        ssr: {
          external:
            config.ssr?.external === true
              ? true
              : [
                  "@nest-boot/common",
                  "@nest-boot/request-context",
                  "@nest-boot/tanstack-start",
                ],
        },
        environments:
          command === "build"
            ? {
                ssr: { build: { rolldownOptions: { input: serverId } } },
              }
            : undefined,
      };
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
          const { configureStart } = await import("@nest-boot/tanstack-start");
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
      return configureDevServer(server, main);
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
