import type { RequestListener } from "node:http";

import type { INestApplication } from "@nestjs/common";
// eslint-disable-next-line nest-boot/common-no-direct-nest-factory -- Vite reloads the application in the same development process.
import { NestFactory } from "@nestjs/core";
import type { Connect, ViteDevServer } from "vite";
import type { RequestAdapter } from "vite-plugin-node";
import { createMiddleware } from "vite-plugin-node/dist/server/index.js";

import type { TanStackStartServerEntry } from "../interfaces/tan-stack-start-server-entry.interface.js";
import { configureStart } from "./configure-start.util.js";

type CreateApp = (factory: typeof NestFactory) => Promise<INestApplication>;

/**
 * Installs Nest after Vite's static and HMR middleware.
 * @param server - Vite development server.
 * @param main - Resolved Nest entry file.
 * @param maxRequestBodySize - Maximum Start request body size in bytes.
 * @returns A hook to install after Vite's own middleware.
 */
export async function configureDevServer(
  server: ViteDevServer,
  main: string,
  maxRequestBodySize?: number,
) {
  // Keep the web module graph independent of the Nest application.
  const serverEntry: TanStackStartServerEntry = {
    async fetch(request, options) {
      const { default: start } = (await server.ssrLoadModule(
        "virtual:tanstack-start-server-entry",
      )) as { default: TanStackStartServerEntry };
      return await start.fetch(request, options);
    },
  };
  let previousFactory: CreateApp | undefined;
  let current: ReturnType<CreateApp> | undefined;
  const adapter: RequestAdapter<CreateApp> = async ({
    app: create,
    req,
    res,
  }) => {
    // Share one bootstrap across requests after a backend edit.
    if (!current || previousFactory !== create) {
      const previous = current;
      previousFactory = create;
      current = (async () => {
        const old = await previous?.catch(() => undefined);
        await old?.close();
        const app = await create(NestFactory);
        try {
          configureStart(app, serverEntry, { maxRequestBodySize });
          return await app.init();
        } catch (error) {
          await app.close();
          throw error;
        }
      })();
    }
    const handler: RequestListener = (await current)
      .getHttpAdapter()
      .getInstance();
    handler(req, res);
  };
  server.httpServer?.once("close", () => {
    void current?.then((app) => app.close()).catch(console.error);
  });

  // Use only the middleware. The full plugin disables browser HMR and replaces the build entry.
  const middleware = (await createMiddleware(server, {
    appPath: main,
    exportName: "createApp",
    adapter,
  })) as (...args: Parameters<Connect.NextHandleFunction>) => Promise<void>;
  // Vite serves assets first, then Nest handles routes and falls through to Start.
  return () => {
    server.middlewares.use((req, res, next) => {
      void middleware(req, res, next).catch(next);
    });
  };
}
