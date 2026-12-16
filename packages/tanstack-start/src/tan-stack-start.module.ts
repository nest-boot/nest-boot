import { type INestApplication, Module } from "@nestjs/common";

import type { TanStackStartServerEntry } from "./interfaces/tan-stack-start-server-entry.interface.js";
import { TanStackStartMiddleware } from "./middlewares/tan-stack-start.middleware.js";
import { ConfigurableModuleClass } from "./tan-stack-start.module-definition.js";
import { TanStackStartCoreModule } from "./tan-stack-start-core.module.js";

/** Mount TanStack Start once with forRoot or forRootAsync in AppModule. */
@Module({ imports: [TanStackStartCoreModule] })
export class TanStackStartModule extends ConfigurableModuleClass {
  /**
   * Attaches the Vite handler before the application initializes.
   * @param app - Nest application created by the HTTP entry.
   * @param entry - Start handler for this application.
   * @param clientDirectory - Built assets. Vite serves assets itself in development.
   */
  static attach(
    app: INestApplication,
    entry: TanStackStartServerEntry,
    clientDirectory?: string,
  ): void {
    app.get(TanStackStartMiddleware).attach(entry, clientDirectory);
  }
}
