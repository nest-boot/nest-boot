import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Module } from "@nestjs/common";
import { WaffoPancake } from "@waffo/pancake-ts";

import {
  BASE_MODULE_OPTIONS_TOKEN,
  MODULE_OPTIONS_TOKEN,
} from "./billing-waffo-pancake.constants.js";
import { WaffoPancakeBillingDriver } from "./drivers/waffo-pancake-billing.driver.js";
import { resolveBillingWaffoPancakeOptions } from "./utils/resolve-billing-waffo-pancake-options.util.js";

/**
 * Singleton core module providing `WaffoPancakeBillingDriver` and `WaffoPancake` for automatic
 * discovery by `@nest-boot/billing`'s `BillingDriverRegistry`.
 */
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: resolveBillingWaffoPancakeOptions,
    },
    WaffoPancakeBillingDriver,
    {
      provide: WaffoPancake,
      inject: [WaffoPancakeBillingDriver],
      useFactory: (driver: WaffoPancakeBillingDriver) => driver.getClient(),
    },
  ],
  exports: [WaffoPancakeBillingDriver, WaffoPancake],
})
export class BillingWaffoPancakeCoreModule {}
