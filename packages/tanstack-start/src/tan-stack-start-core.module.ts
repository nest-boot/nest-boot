import { RequestContextModule } from "@nest-boot/request-context";
import { Module, type NestModule } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";

import { TanStackStartMiddleware } from "./middlewares/tan-stack-start.middleware.js";

/** Hosts Start after backend routes and before Nest's default 404 handler. */
@Module({
  imports: [RequestContextModule],
  providers: [TanStackStartMiddleware],
})
export class TanStackStartCoreModule implements NestModule {
  /**
   * Creates the singleton web host.
   * @param httpAdapterHost - The application's HTTP adapter host.
   * @param tanStackStartMiddleware - Handler for assets, SSR and server functions.
   */
  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly tanStackStartMiddleware: TanStackStartMiddleware,
  ) {}

  /**
   * Defers mounting until controllers and late adapter routes such as GraphQL are ready.
   * @throws {Error} If an application enables Start without the Express adapter.
   */
  configure(): void {
    if (!this.tanStackStartMiddleware.enabled) {
      return;
    }
    const adapter = this.httpAdapterHost.httpAdapter;
    if (adapter.getType() !== "express") {
      throw new Error("TanStack Start requires the Nest Express adapter.");
    }

    // Nest installs its 404 after all onModuleInit hooks. Intercept only that call.
    // eslint-disable-next-line @typescript-eslint/unbound-method -- Restore the exact method and invoke it with the original receiver.
    const { setNotFoundHandler } = adapter;
    adapter.setNotFoundHandler = (...args) => {
      adapter.setNotFoundHandler = setNotFoundHandler;
      adapter.use(
        this.tanStackStartMiddleware.use.bind(this.tanStackStartMiddleware),
      );
      return setNotFoundHandler.call(adapter, ...args);
    };
  }
}
