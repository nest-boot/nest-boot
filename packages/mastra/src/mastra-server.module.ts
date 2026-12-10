import {
  BodyLimitMiddleware,
  JsonBodyMiddleware,
  MastraExceptionFilter,
  MastraService,
  MastraThrottleGuard,
  RequestContextService,
  RequestTrackingInterceptor,
  RouteHandlerService,
  ShutdownService,
  StreamingInterceptor,
  TracingInterceptor,
} from "@mastra/nestjs";
import {
  Inject,
  type MiddlewareConsumer,
  Module,
  type NestModule,
  type Type,
} from "@nestjs/common";

import type { MastraController } from "./controllers/mastra.controller.js";
import { MASTRA_CONTROLLER_TYPE } from "./mastra.constants.js";
import { MastraModule } from "./mastra.module.js";
import { ConfigurableModuleClass } from "./mastra-server.module-definition.js";
import { MastraStudioService } from "./services/mastra-studio.service.js";
/** Exposes the Nest-hosted Mastra HTTP API. */
@Module({
  imports: [MastraModule],
  providers: [
    MastraStudioService,
    BodyLimitMiddleware,
    JsonBodyMiddleware,
    MastraService,
    MastraExceptionFilter,
    MastraThrottleGuard,
    RequestContextService,
    RequestTrackingInterceptor,
    RouteHandlerService,
    ShutdownService,
    StreamingInterceptor,
    TracingInterceptor,
  ],
  exports: [MastraService],
})
export class MastraServerModule
  extends ConfigurableModuleClass
  implements NestModule
{
  constructor(
    @Inject(MASTRA_CONTROLLER_TYPE)
    private readonly controller: Type<MastraController>,
  ) {
    super();
  }

  /**
   * Applies Mastra's body limit and JSON parser to API requests.
   * @param consumer - Nest middleware consumer.
   */
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(BodyLimitMiddleware, JsonBodyMiddleware)
      .forRoutes(this.controller);
  }
}
