import { ConfigurableModuleBuilder } from "@nest-boot/common";

import { BASE_MODULE_OPTIONS_TOKEN as FILE_BASE_OPTIONS_TOKEN } from "./file.constants.js";
import { FileCoreModule } from "./file-core.module.js";
import type { FileModuleExtras } from "./interfaces/file-module-extras.interface.js";
import type { FileModuleOptions } from "./interfaces/file-module-options.interface.js";
import { configureFileModule } from "./utils/configure-file-module.util.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<FileModuleOptions>({
  optionsInjectionToken: FILE_BASE_OPTIONS_TOKEN,
})
  .setClassMethodName("forRoot")
  .setExtras<FileModuleExtras>(
    {
      fileRedirectController: undefined,
      temporaryFileUploadResolver: undefined,
    },
    (definition, extras) =>
      configureFileModule(definition, extras, FileCoreModule),
  )
  .build();
