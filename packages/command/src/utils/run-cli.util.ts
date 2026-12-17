import "reflect-metadata";

import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

import type { RunCliOptions } from "../interfaces/run-cli-options.interface.js";
import { resolveCliEntry } from "./resolve-cli-entry.util.js";

/**
 * Executes a project's CLI entry, which owns its bootstrap and exit code.
 * @param options - Project directory and entry resolution settings.
 */
export async function runCli(options: RunCliOptions = {}): Promise<void> {
  const cwd = options.cwd ?? process.cwd();
  const entry = resolveCliEntry(
    cwd,
    // eslint-disable-next-line no-restricted-properties -- CLI bootstrap selects compiled vs TypeScript entry before loading the app.
    options.production ?? process.env.NODE_ENV === "production",
  );
  process.argv[1] = entry;
  if (entry.endsWith(".ts")) {
    // A globally installed nb must use the application's Vite installation.
    const vite = createRequire(entry).resolve("vite");
    const { runnerImport }: typeof import("vite") = await import(
      pathToFileURL(vite).href
    );
    await runnerImport(entry, {
      root: cwd,
      resolve: { tsconfigPaths: true },
    });
    return;
  }

  await import(pathToFileURL(entry).href);
}
