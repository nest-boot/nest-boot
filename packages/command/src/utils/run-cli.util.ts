import "reflect-metadata";

import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { Plugin } from "vite";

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
    options.production ?? process.env.NODE_ENV === "production",
  );
  process.argv[1] = entry;
  if (entry.endsWith(".ts")) {
    // A globally installed nb must use the application's Vite installation.
    const path = createRequire(entry).resolve("vite");
    const vite: typeof import("vite") = await import(pathToFileURL(path).href);
    await vite.runnerImport(entry, {
      root: cwd,
      resolve: { tsconfigPaths: true },
      plugins: [databaseImports(vite)],
    });
    return;
  }

  await import(pathToFileURL(entry).href);
}

/**
 * Let MikroORM discover source files through the same runner as the CLI.
 * @param vite - Application's Vite installation.
 * @returns A plugin scoped to the source CLI's lifetime.
 */
function databaseImports(vite: typeof import("vite")): Plugin {
  type ImportProvider = (id: string) => Promise<unknown>;
  // MikroORM's fs.dynamicImport reads this hook for seeders, migrations and entities.
  const runtime = globalThis as { dynamicImportProvider?: ImportProvider };
  let provider: ImportProvider | undefined;

  return {
    name: "nest-boot:database-imports",
    perEnvironmentStartEndDuringDev: true,
    buildStart() {
      const env = this.environment;
      if (
        runtime.dynamicImportProvider ||
        !vite.isRunnableDevEnvironment(env)
      ) {
        return;
      }
      provider = (id) => env.runner.import(fileURLToPath(id));
      runtime.dynamicImportProvider = provider;
    },
    closeBundle() {
      if (runtime.dynamicImportProvider === provider) {
        delete runtime.dynamicImportProvider;
      }
    },
  };
}
