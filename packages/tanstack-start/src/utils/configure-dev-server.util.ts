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
 * @returns Hooks to install the middleware and await Nest shutdown.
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

  let closed = false;
  let current:
    | { createApp: CreateApp; app: Promise<INestApplication> }
    | undefined;

  const closeApp = async () => {
    const app = await current?.app.catch(() => undefined);
    await app?.close();
  };

  const bootstrap = async (createApp: CreateApp) => {
    await closeApp();
    const app = await createApp();
    try {
      configureStart(app, serverEntry);
      return await app.init();
    } catch (error) {
      await app.close();
      throw error;
    }
  };

  const getApp = async (): Promise<INestApplication | undefined> => {
    const { createApp }: { createApp?: CreateApp } =
      await server.ssrLoadModule(main);
    // Vite can close while evaluating the entry, before any bootstrap exists.
    if (closed) {
      return;
    }
    if (typeof createApp !== "function") {
      throw new TypeError(`Expected ${main} to export createApp().`);
    }
    // All requests after the same edit share one in-flight bootstrap.
    if (current?.createApp !== createApp) {
      const app = bootstrap(createApp).catch((error: unknown) => {
        // A backend edit may already have started a newer application.
        if (current?.app === app) {
          current = undefined;
        }
        throw error;
      });
      current = { createApp, app };
    }
    return await current.app;
  };

  return {
    close: async () => {
      closed = true;
      await closeApp();
    },
    install: () => {
      server.middlewares.use((req, res, next) => {
        void getApp()
          .then((app) => {
            if (!app || closed) {
              next();
              return;
            }
            const handler = app
              .getHttpAdapter()
              .getInstance() as RequestListener;
            handler(req, res);
          })
          .catch(next);
      });
    },
  };
}
