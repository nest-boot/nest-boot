import type { MastraServerModuleOptions } from "../types/mastra-server-module-options.type.js";

/** Configuration for the Mastra HTTP server controller and `@mastra/nestjs` runtime. */
export interface MastraServerOptions extends MastraServerModuleOptions {
  /**
   * Class decorators applied to the Mastra HTTP controller, defaulting to `[GuardAuthorize("manage", Mastra)]`.
   *
   * Supports metadata decorators (`Public()`, `SkipThrottle()`) and Nest enhancers
   * (`@GuardAuthorize`, `@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: readonly ClassDecorator[];
}
