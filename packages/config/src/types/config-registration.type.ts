import type { DynamicModule } from "@nestjs/common";

import type { ConfigModuleOptions } from "./config-module-options.type.js";

/** An environment loaded during registration or options resolved by Nest DI. */
export type ConfigRegistration = ConfigModuleOptions & {
  environment?: DynamicModule;
};
