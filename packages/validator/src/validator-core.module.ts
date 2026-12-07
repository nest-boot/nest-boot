import { Module } from "@nestjs/common";
import { APP_PIPE } from "@nestjs/core";

import type { ValidatorModuleOptions } from "./interfaces/validator-module-options.interface.js";
import { ZodValidationPipe } from "./pipes/zod-validation.pipe.js";
import { MODULE_OPTIONS_TOKEN } from "./validator.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./validator.module-definition.js";

/** Singleton core module registering the global Zod validation pipe. */
@Module({
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (
        options?: ValidatorModuleOptions,
      ): ValidatorModuleOptions => ({ ...options }),
    },
    ZodValidationPipe,
    {
      provide: APP_PIPE,
      useExisting: ZodValidationPipe,
    },
  ],
})
export class ValidatorCoreModule {}
