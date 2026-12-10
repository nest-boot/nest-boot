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
/** Registers the Mastra HTTP API and Studio through forRoot or forRootAsync. */
@Module({})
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
