import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import type { TSESTree } from "@typescript-eslint/utils";
import type { SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { isSymbolFlagSet } from "ts-api-utils";
import * as ts from "typescript";

/** Module specifier string or candidate specifier list matched against imports. */
export type ModuleMatcher = string | readonly string[];

interface EnclosingPackage {
  dir: string;
  name: string;
}

const enclosingPackageCache = new Map<string, EnclosingPackage | null>();

/**
 * Finds the nearest enclosing `package.json` with a valid `"name"` field for `filename`.
 * @param filename - Absolute file path being inspected.
 * @returns Enclosing package metadata, or null when unavailable.
 */
export function findEnclosingPackage(
  filename?: string,
): EnclosingPackage | null {
  if (!filename || !path.isAbsolute(filename)) {
    return null;
  }
  let dir = path.dirname(filename);
  const visited: string[] = [];
  for (;;) {
    const cached = enclosingPackageCache.get(dir);
    if (cached !== undefined) {
      for (const item of visited) {
        enclosingPackageCache.set(item, cached);
      }
      return cached;
    }
    visited.push(dir);
    const pkgPath = path.join(dir, "package.json");
    if (existsSync(pkgPath)) {
      try {
        const parsed = JSON.parse(readFileSync(pkgPath, "utf8")) as {
          name?: unknown;
        };
        if (typeof parsed.name === "string" && parsed.name.length > 0) {
          const found = { dir, name: parsed.name };
          for (const item of visited) {
            enclosingPackageCache.set(item, found);
          }
          return found;
        }
      } catch {
        // Ignore unreadable package.json files and continue walking upward.
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      for (const item of visited) {
        enclosingPackageCache.set(item, null);
      }
      return null;
    }
    dir = parent;
  }
}

/**
 * Checks whether `moduleName` directly equals or belongs to `modules`.
 * @param modules - Target module specifier(s).
 * @param moduleName - Raw import source value.
 * @returns True when `moduleName` matches `modules`.
 */
export function matchesDirectModule(
  modules: ModuleMatcher,
  moduleName: string,
): boolean {
  return typeof modules === "string"
    ? modules === moduleName
    : modules.includes(moduleName);
}

const matchesOriginPackage = (
  modules: ModuleMatcher,
  pkg: EnclosingPackage,
  declFile: string,
): boolean => {
  const candidates = typeof modules === "string" ? [modules] : modules;
  const relFile = path.relative(pkg.dir, declFile).replaceAll("\\", "/");
  return candidates.some((candidate) => {
    if (candidate === pkg.name) {
      return true;
    }
    if (!candidate.startsWith(`${pkg.name}/`)) {
      return false;
    }
    const subpath = candidate.slice(pkg.name.length + 1);
    return (
      relFile === subpath ||
      relFile.startsWith(`${subpath}/`) ||
      relFile.startsWith(`${subpath}.`)
    );
  });
};

/**
 * Resolves the canonical exported name via TypeScript's symbol graph when `specifier`
 * re-exports or points inside a package matched by `modules`.
 * @param source - The ESLint source code for the current file.
 * @param modules - Target module specifier(s).
 * @param specifier - Named or namespace import specifier AST node.
 * @param memberName - Property name accessed on a namespace import, or null for named imports.
 * @returns Canonical symbol name declared in a matching package, or null.
 */
export function resolveSymbolOriginName(
  source: Readonly<SourceCode>,
  modules: ModuleMatcher,
  specifier: TSESTree.ImportSpecifier | TSESTree.ImportNamespaceSpecifier,
  memberName: string | null,
): string | null {
  const services = source.parserServices;
  const program = services?.program;
  const nodeMap = services?.esTreeNodeToTSNodeMap;
  if (!program || !nodeMap) {
    return null;
  }
  try {
    const checker = program.getTypeChecker();
    const tsNode = nodeMap.get(specifier);
    let sym = checker.getSymbolAtLocation(
      ts.isImportSpecifier(tsNode) || ts.isNamespaceImport(tsNode)
        ? tsNode.name
        : tsNode,
    );
    if (!sym) {
      return null;
    }
    if (isSymbolFlagSet(sym, ts.SymbolFlags.Alias)) {
      sym = checker.getAliasedSymbol(sym);
    }
    if (memberName !== null) {
      const exported = checker
        .getExportsOfModule(sym)
        .find((item) => item.name === memberName);
      if (!exported) {
        return null;
      }
      sym = isSymbolFlagSet(exported, ts.SymbolFlags.Alias)
        ? checker.getAliasedSymbol(exported)
        : exported;
    }
    return getSymbolOriginName(sym, modules);
  } catch {
    // Fall back when TypeScript symbol resolution is unavailable.
  }
  return null;
}

/**
 * Gets a resolved symbol's name when its declaration belongs to a target package.
 * @param symbol - TypeScript symbol after alias resolution.
 * @param modules - Allowed module specifiers.
 * @returns Canonical name for a matching declaration.
 */
export function getSymbolOriginName(
  symbol: ts.Symbol,
  modules: ModuleMatcher,
): string | null {
  for (const declaration of symbol.declarations ?? []) {
    const file = declaration.getSourceFile().fileName;
    const pkg = findEnclosingPackage(file);
    if (pkg && matchesOriginPackage(modules, pkg, file)) {
      return symbol.name;
    }
  }
  return null;
}
