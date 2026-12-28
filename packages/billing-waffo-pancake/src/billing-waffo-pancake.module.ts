import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./billing-waffo-pancake.module-definition.js";
import { BillingWaffoPancakeCoreModule } from "./billing-waffo-pancake-core.module.js";

/**
 * Registers `WaffoPancakeBillingDriver` with `@nest-boot/billing` via NestJS dependency injection.
 * Call `BillingWaffoPancakeModule.forRoot(...)` / `forRootAsync(...)` once in `AppModule` to enable Waffo Pancake,
 * and import static `BillingWaffoPancakeModule` in feature modules injecting `WaffoPancakeBillingDriver` or `WaffoPancake`.
 */
@Module({
  imports: [BillingWaffoPancakeCoreModule],
  exports: [BillingWaffoPancakeCoreModule],
})
export class BillingWaffoPancakeModule extends ConfigurableModuleClass {}
