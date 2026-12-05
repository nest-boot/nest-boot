import type { MastraServerModuleOptions } from "../types/mastra-server-module-options.type.js";

export interface MastraServerOptions extends MastraServerModuleOptions {
  /** Whether to register the Mastra HTTP server controller and middleware (default: `true` when `server` object is provided). */
  enabled?: boolean;

  /**
   * Class decorators applied to the Mastra HTTP controller, defaulting to `[GuardAuthorize("manage", Mastra)]`.
   *
   * Supports metadata decorators (`Public()`, `SkipThrottle()`) and Nest enhancers
   * (`@GuardAuthorize`, `@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: ClassDecorator[];
}
