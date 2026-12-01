import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

import ts from "typescript";

import { matchesPathsPattern } from "./matches-paths-pattern.util.js";

/**
 * Resolves a non-relative `compilerOptions.paths` alias to a `file:` URL.
 * @param specifier - Module specifier written in TypeScript source.
 * @param containingFile - Absolute file path of the importing module.
 * @param compilerOptions - Active project compiler options.
 * @returns The resolved `file:` URL, or `undefined` when no local alias target matches.
 */
export function resolvePathAlias(
  specifier: string,
  containingFile: string,
  compilerOptions: ts.CompilerOptions,
): string | undefined {
  if (!matchesPathsPattern(specifier, compilerOptions.paths)) {
    return undefined;
  }
  const { resolvedModule } = ts.resolveModuleName(
    specifier,
    containingFile,
    compilerOptions,
    ts.sys,
  );
  if (!resolvedModule || resolvedModule.isExternalLibraryImport) {
    return undefined;
  }
  const { resolvedFileName } = resolvedModule;
  if (resolvedFileName.endsWith(".d.ts")) {
    const runtimePath = `${resolvedFileName.slice(0, -5)}.js`;
    return existsSync(runtimePath)
      ? pathToFileURL(runtimePath).href
      : undefined;
  }
  return pathToFileURL(resolvedFileName).href;
}
