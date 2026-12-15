import { createRouter } from "@tanstack/react-router";

import { routeTree } from "./routeTree.gen.js";

/** @returns A router for one document request or browser session. */
export function getRouter() {
  return createRouter({ routeTree });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
