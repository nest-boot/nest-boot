import type { ConfigService } from "@nest-boot/config";

import type { ViewModuleOptions } from "../types/view-module-options.type.js";

/**
 * Resolves Liquid template engine options with defaults.
 * @param options - Explicit view module options, if provided.
 * @param configService - Supplies the default template cache policy.
 * @returns Resolved Liquid template engine options.
 */
export function resolveViewOptions(
  options: ViewModuleOptions | undefined,
  configService: ConfigService,
): ViewModuleOptions {
  const rawOptions = options ?? {};

  return {
    ...rawOptions,
    cache: rawOptions.cache ?? configService.isProduction,
    outputEscape: rawOptions.outputEscape ?? "escape",
    root: rawOptions.root ?? ["views/"],
    partials: rawOptions.partials ?? ["views/partials/"],
    layouts: rawOptions.layouts ?? ["views/layouts/"],
    extname: rawOptions.extname ?? ".liquid",
  };
}
