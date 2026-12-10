import { BodyLimitMiddleware, JsonBodyMiddleware } from "@mastra/nestjs";
import {
  Inject,
  type MiddlewareConsumer,
  Module,
  type NestModule,
  Optional,
  type Type,
} from "@nestjs/common";

import type { MastraController } from "./controllers/mastra.controller.js";
import { MASTRA_CONTROLLER_TYPE } from "./mastra.constants.js";
import { ConfigurableModuleClass } from "./mastra-server.module-definition.js";
import { MastraServerCoreModule } from "./mastra-server-core.module.js";
/** Exposes the server adapter and registers HTTP endpoints through forRoot. */
@Module({
  imports: [MastraServerCoreModule],
  exports: [MastraServerCoreModule],
})
export class MastraServerModule
  extends ConfigurableModuleClass
  implements NestModule
{
  constructor(
    @Optional()
    @Inject(MASTRA_CONTROLLER_TYPE)
    private readonly controller?: Type<MastraController>,
  ) {
    super();
  }

  /**
   * Applies Mastra's body limit and JSON parser to API requests.
   * @param consumer - Nest middleware consumer.
   */
  configure(consumer: MiddlewareConsumer): void {
    if (!this.controller) {
      return;
    }
    consumer
      .apply(BodyLimitMiddleware, JsonBodyMiddleware)
      .forRoutes(this.controller);
  }
}
