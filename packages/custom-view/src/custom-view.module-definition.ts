import { ConfigurableModuleBuilder } from "@nest-boot/common";
import type { EntityPrimaryKeyOptions } from "@nest-boot/database";

import { CUSTOM_VIEW_OPTIONS } from "./custom-view.constants.js";

export const { ConfigurableModuleClass } =
  new ConfigurableModuleBuilder<EntityPrimaryKeyOptions>({
    optionsInjectionToken: CUSTOM_VIEW_OPTIONS,
  })
    .setClassMethodName("forRoot")
    .build({});
