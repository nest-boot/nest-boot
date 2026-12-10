import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { TemporaryDirectoryModuleOptions } from "./interfaces/temporary-directory-module-options.interface.js";

export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<TemporaryDirectoryModuleOptions>()
    .setClassMethodName("forRoot")
    .build({});
