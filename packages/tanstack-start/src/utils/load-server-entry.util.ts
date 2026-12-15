import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import type { TanStackStartServerEntry } from "../interfaces/tan-stack-start-server-entry.interface.js";

/**
 * Loads the built entry once, before accepting HTTP traffic.
 * @param entry - Default export or a path relative to the working directory.
 * @returns Validated server entry.
 * @throws {TypeError} If the module does not provide a default Fetch handler.
 */
export async function loadServerEntry(
  entry: string | TanStackStartServerEntry = "dist/web/server/server.js",
): Promise<TanStackStartServerEntry> {
  const handler: TanStackStartServerEntry =
    typeof entry === "string"
      ? (await import(pathToFileURL(resolve(entry)).href)).default
      : entry;
  if (typeof handler?.fetch !== "function") {
    throw new TypeError(
      "TanStack Start server entry must export a default object with fetch().",
    );
  }
  return handler;
}
