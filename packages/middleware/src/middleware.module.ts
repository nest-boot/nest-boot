import { Module, type NestModule } from "@nestjs/common";

import { MiddlewareManager } from "./middleware.manager.js";

/** Mounts ordered middleware on the HTTP adapter before Nest registers routes. */
@Module({
  providers: [MiddlewareManager],
  exports: [MiddlewareManager],
})
export class MiddlewareModule implements NestModule {
  /**
   * Creates the middleware module.
   * @param middlewareManager - Application middleware registry.
   */
  constructor(private readonly middlewareManager: MiddlewareManager) {}

  /** Nest invokes this hook after creating modules and before registering controllers. */
  configure(): void {
    this.middlewareManager.configure();
  }
}
