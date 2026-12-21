import { ConfigurableModuleBuilder } from "@nest-boot/common";
import type { EntityPrimaryKeyOptions } from "@nest-boot/database";
import { Module } from "@nestjs/common";

import { CUSTOM_FIELD_OPTIONS } from "./custom-field.constants.js";

export const { ConfigurableModuleClass } =
  new ConfigurableModuleBuilder<EntityPrimaryKeyOptions>({
    optionsInjectionToken: CUSTOM_FIELD_OPTIONS,
  })
    .setClassMethodName("forRoot")
    .setExtras({}, ({ module }, _, optionsHost) => {
      // Reuse the static module so root configuration never registers a second set of resolvers.
      @Module({})
      class CustomFieldOptionsModule {}

      return {
        module: CustomFieldOptionsModule,
        imports: [module, optionsHost],
        exports: [module],
      };
    })
    .build({});
