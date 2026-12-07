import type { ViewModuleOptions } from "../types/view-module-options.type.js";

/**
 * Resolves Liquid template engine options with defaults.
 * @param options - Explicit view module options, if provided.
 * @returns Resolved Liquid template engine options.
 */
export function resolveViewOptions(
  options?: ViewModuleOptions,
): ViewModuleOptions {
  const rawOptions = options ?? {};

  return {
    ...rawOptions,
    outputEscape: rawOptions.outputEscape ?? "escape",
    root: rawOptions.root ?? ["views/"],
    partials: rawOptions.partials ?? ["views/partials/"],
    layouts: rawOptions.layouts ?? ["views/layouts/"],
    extname: rawOptions.extname ?? ".liquid",
  };
}
