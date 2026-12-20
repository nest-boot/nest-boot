import { relative, resolve } from "node:path";

import { tanstackStart as start } from "@tanstack/react-start/plugin/vite";
import { normalizePath, type Plugin, type PluginOption } from "vite";

import type { TanStackStartOptions } from "../types/tan-stack-start-options.type.js";

const runtimeId = "@nest-boot/tanstack-start/runtime";
const resolvedId = "\0nest-boot:tanstack-start";

/**
 * Mounts TanStack Start after Nest routes in development and production.
 * @param options - Start configuration and production static root.
 * @returns The official Start plugins and Nest application setup.
 */
export function tanstackStart(
  options: TanStackStartOptions = {},
): PluginOption[] {
  const { srcDirectory = "web", clientDirectory, ...rest } = options;
  let clientOutput: string;
  const integration: Plugin = {
    name: "nest-boot:tanstack-start",
    config(config) {
      return {
        ssr: {
          external:
            config.ssr?.external === true
              ? true
              : ["@nest-boot/request-context", runtimeId],
        },
      };
    },
    configResolved: {
      // Validate the plugin pair before Start begins generating files.
      order: "pre",
      handler(config) {
        if (
          !config.plugins.some((plugin) => plugin.name === "nest-boot:vite")
        ) {
          throw new Error(
            "Add nestBoot() from @nest-boot/vite to use tanstackStart().",
          );
        }
        const { client, ssr } = config.environments;
        clientOutput = normalizePath(
          relative(
            resolve(config.root, ssr.build.outDir),
            resolve(config.root, client.build.outDir),
          ),
        );
      },
    },
    resolveId(id) {
      if (id === "virtual:nest-boot/app") {
        return resolvedId;
      }
    },
    load(id) {
      if (id !== resolvedId) {
        return;
      }
      // Load the latest web handler on each request without invalidating the Nest entry.
      const handler =
        this.environment.mode === "dev"
          ? `
        const handler = {
          async fetch(request) {
            const { default: start } = await import("virtual:tanstack-start-server-entry");
            return start.fetch(request);
          }
        };
        const assets = false;
      `
          : `
        import { resolve } from "node:path";
        import handler from "virtual:tanstack-start-server-entry";
        const assets = ${JSON.stringify(clientDirectory)} ?? resolve(import.meta.dirname, ${JSON.stringify(clientOutput)});
      `;
      return `
        import { configureStart } from "${runtimeId}";
        ${handler}
        export default handler;
        export function configureApp(app) {
          configureStart(app, handler, assets);
        }
      `;
    },
  };
  return [
    ...start({
      ...rest,
      srcDirectory,
      vite: { ...rest.vite, installDevServerMiddleware: false },
    }),
    integration,
  ];
}
