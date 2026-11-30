import type { MastraServerModuleOptions } from "../types/mastra-server-module-options.type.js";

export interface MastraServerOptions extends MastraServerModuleOptions {
  /** Whether to register the Mastra HTTP server controller and middleware (default: `true` when `server` object is provided). */
  enabled?: boolean;

  /**
   * Class decorators applied to the Mastra HTTP controller, defaulting to `[Can("manage", Mastra)]`.
   *
   * Supports both metadata decorators (such as `Can()`, `Public()`, or `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: ClassDecorator[];
}
