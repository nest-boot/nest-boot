import type { RequestListener } from "node:http";

import type { INestApplication } from "@nestjs/common";
import type { ServerEntry } from "@tanstack/react-start/server-entry";
import type { ViteDevServer } from "vite";

import { configureStart } from "./configure-start.util.js";

type CreateApp = () => Promise<INestApplication>;

/**
 * Installs Nest after Vite's static and HMR middleware.
 * @param server - Vite development server.
 * @param main - Resolved Nest entry file.
 * @returns A hook to install after Vite's own middleware.
 */
export function configureDevServer(server: ViteDevServer, main: string) {
  // Reload Start independently so page edits keep the Nest application alive.
  const serverEntry: ServerEntry = {
    async fetch(request) {
      const { default: start } = (await server.ssrLoadModule(
        "virtual:tanstack-start-server-entry",
      )) as { default: ServerEntry };
      return await start.fetch(request);
    },
  };

  let current:
    | { createApp: CreateApp; app: Promise<INestApplication> }
    | undefined;

  const bootstrap = async (
    createApp: CreateApp,
    previous?: Promise<INestApplication>,
  ) => {
    const old = await previous?.catch(() => undefined);
    await old?.close();
    const app = await createApp();
    try {
      configureStart(app, serverEntry);
      return await app.init();
    } catch (error) {
      await app.close();
      throw error;
    }
  };

  const getHandler = async (): Promise<RequestListener> => {
    const { createApp }: { createApp?: CreateApp } =
      await server.ssrLoadModule(main);
    if (typeof createApp !== "function") {
      throw new TypeError(`Expected ${main} to export createApp().`);
    }
    // All requests after the same edit share one in-flight bootstrap.
    if (current?.createApp !== createApp) {
      const app = bootstrap(createApp, current?.app).catch((error: unknown) => {
        // A backend edit may already have started a newer application.
        if (current?.app === app) {
          current = undefined;
        }
        throw error;
      });
      current = { createApp, app };
    }
    const app = await current.app;
    return app.getHttpAdapter().getInstance() as RequestListener;
  };

  server.httpServer?.once("close", () => {
    void current?.app.then((app) => app.close()).catch(console.error);
  });

  return () => {
    server.middlewares.use((req, res, next) => {
      void getHandler()
        .then((handler) => {
          handler(req, res);
        })
        .catch(next);
    });
  };
}
