import type { INestApplication } from "@nestjs/common";
import type { ServerEntry } from "@tanstack/react-start/server-entry";
import express from "express";

import { createStartHandler } from "./create-start-handler.util.js";

/**
 * Installs static files before Nest initialization and Start just before the 404.
 * @param app - Uninitialized Nest application.
 * @param entry - Start Fetch entry resolved by Vite.
 * @param clientDirectory - Static root when the production server hosts assets.
 * @throws {Error} If the application uses an unsupported HTTP adapter.
 * @internal
 */
export function configureStart(
  app: INestApplication,
  entry: ServerEntry,
  clientDirectory?: string | false,
): void {
  const adapter = app.getHttpAdapter();
  // eslint-disable-next-line @typescript-eslint/unbound-method -- Restore the original method with its receiver.
  const { setNotFoundHandler } = adapter;
  if (adapter.getType() !== "express" || !setNotFoundHandler) {
    throw new Error("TanStack Start requires the Nest Express adapter.");
  }
  const handler = createStartHandler(entry);
  if (clientDirectory) {
    app.use(express.static(clientDirectory, { index: false, redirect: false }));
  }

  // Nest registers its 404 after controllers and late adapter routes such as GraphQL.
  adapter.setNotFoundHandler = (...args) => {
    adapter.setNotFoundHandler = setNotFoundHandler;
    adapter.use(handler);
    return setNotFoundHandler.call(adapter, ...args);
  };
}
