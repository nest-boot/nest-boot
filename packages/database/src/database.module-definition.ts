import { ConfigurableModuleBuilder } from "@nest-boot/common";

import {
  BASE_MODULE_OPTIONS_TOKEN,
  DATABASE_ASYNC_DRIVER,
} from "./database.constants.js";
import { DatabaseDriverModule } from "./database-driver.module.js";
import type { DatabaseModuleOptions } from "./types/database-module-options.type.js";
import { createDriverProviders } from "./utils/create-driver-providers.util.js";

export const { ConfigurableModuleClass } =
  new ConfigurableModuleBuilder<DatabaseModuleOptions>({
    optionsInjectionToken: BASE_MODULE_OPTIONS_TOKEN,
  })
    .setClassMethodName("forRoot")
    // Keep the synchronous driver in the ORM options while also accepting it
    // alongside the async factory as an ORM fallback and DI alias selector.
    .setExtras<Pick<DatabaseModuleOptions, "driver">>(
      {},
      (definition, { driver }) => {
        if (!driver) {
          return definition;
        }

        const { providers, exports } = createDriverProviders(driver);

        return {
          ...definition,
          imports: [
            ...(definition.imports ?? []),
            {
              module: DatabaseDriverModule,
              global: true,
              providers: [
                { provide: DATABASE_ASYNC_DRIVER, useValue: driver },
                ...providers,
              ],
              exports: [DATABASE_ASYNC_DRIVER, ...exports],
            },
          ],
          // Keep aliases on the root registration for strict lookups.
          providers: [...(definition.providers ?? []), ...providers],
          exports: [...(definition.exports ?? []), ...exports],
        };
      },
    )
    .build({});
