import { createRequire } from "node:module";
import { resolve, sep } from "node:path";

import type { Rule } from "eslint";

type ResolutionContext = Pick<
  Rule.RuleContext,
  "cwd" | "physicalFilename" | "settings"
>;

const require = createRequire(import.meta.url);
// Resolve from this package so applications need only install the preset.
const typescriptResolver = require.resolve("eslint-import-resolver-typescript");
const settingsByRoot = new WeakMap<
  ResolutionContext["settings"],
  Map<string, ResolutionContext["settings"]>
>();

/**
 * Finds the application's root for a file matched by the app preset.
 * @param context - The linted file and its ESLint working directory or root override.
 * @returns The absolute application root.
 */
export function getAppRoot(context: ResolutionContext): string {
  const configuredRoot = context.settings["boundaries/root-path"];
  if (typeof configuredRoot === "string") {
    return resolve(context.cwd, configuredRoot);
  }

  const sourceDirectory = `${sep}src${sep}app${sep}`;
  if (
    context.physicalFilename.startsWith(resolve(context.cwd, "src/app") + sep)
  ) {
    return context.cwd;
  }

  // A flat config with basePath can apply the preset to a nested application.
  const sourceIndex = context.physicalFilename.lastIndexOf(sourceDirectory);
  return sourceIndex > 0
    ? context.physicalFilename.slice(0, sourceIndex)
    : context.cwd;
}

/**
 * Applies one project root to both dependencies and cycle detection.
 * @param context - ESLint rule context with the consumer's original settings.
 * @returns A context with project-aware resolution settings.
 */
export function withAppResolution<Context extends ResolutionContext>(
  context: Context,
): Context {
  const appRoot = getAppRoot(context);
  let roots = settingsByRoot.get(context.settings);
  if (!roots) {
    roots = new Map();
    settingsByRoot.set(context.settings, roots);
  }

  let settings = roots.get(appRoot);
  if (!settings) {
    const resolver = {
      [typescriptResolver]: { project: resolve(appRoot, "tsconfig.json") },
    };
    settings = {
      ...context.settings,
      "boundaries/root-path": appRoot,
      "import/resolver": context.settings["import/resolver"] ?? resolver,
      "import-x/resolver": context.settings["import-x/resolver"] ?? resolver,
    };
    roots.set(appRoot, settings);
  }

  return Object.create(context, { settings: { value: settings } }) as Context;
}
