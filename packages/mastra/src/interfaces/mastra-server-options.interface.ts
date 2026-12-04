import type { MastraServerModuleOptions } from "../types/mastra-server-module-options.type.js";

export interface MastraServerOptions extends MastraServerModuleOptions {
  /** Whether to register the Mastra HTTP server controller and middleware (default: `true` when `server` object is provided). */
  enabled?: boolean;

  /**
   * Class decorators applied to the Mastra HTTP controller, defaulting to `[PreAuthorize("manage", Mastra)]`.
   *
   * Supports authorization decorators (`PreAuthorize()`), metadata decorators (`Public()`, `SkipThrottle()`),
   * and Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: ClassDecorator[];
}
