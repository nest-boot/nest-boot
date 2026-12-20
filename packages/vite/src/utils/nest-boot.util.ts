import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { normalizePath, type Plugin, type UserConfig } from "vite";

import type { NestBootOptions } from "../interfaces/nest-boot-options.interface.js";
import { appId } from "../vite.constants.js";

const serverId = "virtual:nest-boot/server";

/**
 * Builds the optional CLI entry relative to the Vite project root.
 * @param config - The project's Vite configuration.
 * @returns A server build environment when the project has a CLI.
 */
function cliEnvironment(config: UserConfig): UserConfig["environments"] {
  const cli = resolve(config.root ?? ".", "src/cli.ts");
  if (!existsSync(cli)) {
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
          input: { cli: normalizePath(cli) },
          output: { entryFileNames: "[name].js" },
        },
      },
    },
  };
}

/**
 * Runs Nest behind Vite in development and builds a standalone Node server.
 * @param options - Nest entry configuration.
 * @returns The Nest Vite plugin.
 */
export function nestBoot(options: NestBootOptions = {}): Plugin {
  const { entry = "src/main.ts" } = options;
  let main: string;
  // A restart configures the replacement before closing the previous server.
  const shutdowns: (() => Promise<void>)[] = [];
  return {
    name: "nest-boot:vite",
    config(config, { command }) {
      const defaults = {
        appType: "custom" as const,
        resolve: { tsconfigPaths: config.resolve?.tsconfigPaths ?? true },
      };
      if (command === "serve") {
        return defaults;
      }
      const cli = cliEnvironment(config);
      return {
        ...defaults,
        builder: {
          buildApp:
            config.builder?.buildApp ??
            (async (builder) => {
              await builder.build(builder.environments.ssr);
            }),
        },
        environments: {
          ...cli,
          ssr: {
            build: {
              ssr: true,
              copyPublicDir: false,
              // The optional CLI already cleared the parent output directory.
              ...(cli && { emptyOutDir: false }),
              rolldownOptions: { input: serverId },
            },
          },
        },
      };
    },
    buildApp: {
      // Build the parent output before any nested outputs.
      order: "pre",
      async handler(builder) {
        if ("nestBootCli" in builder.environments) {
          await builder.build(builder.environments.nestBootCli);
        }
      },
    },
    configResolved(config) {
      main = normalizePath(resolve(config.root, entry));
    },
    resolveId: {
      // An integration may supply the application setup module before this fallback.
      order: "post",
      handler(id) {
        if (id === serverId || id === appId) {
          return "\0" + id;
        }
      },
    },
    load(id) {
      if (id === "\0" + appId) {
        return "export default undefined; export function configureApp() {}";
      }
      if (id !== "\0" + serverId) {
        return;
      }
      return `
        import handler, { configureApp } from "${appId}";
        export default handler;
        if (import.meta.main) {
          const { createApp, listen } = await import(${JSON.stringify(main)});
          const app = await createApp();
          configureApp(app);
          if (listen) {
            await listen(app);
          } else {
            await app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? "127.0.0.1");
          }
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
}
