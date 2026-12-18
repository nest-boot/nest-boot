import "reflect-metadata";

import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

import { ConfigService } from "@nest-boot/config";

import { resolveCliEntry } from "./resolve-cli-entry.util.js";

/** Executes the CLI entry in the current working directory. */
export async function runCli(): Promise<void> {
  const cwd = process.cwd();
  const entry = resolveCliEntry(cwd, ConfigService.isProduction);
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
