import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./billing.module-definition.js";
import { BillingCoreModule } from "./billing-core.module.js";

/**
 * Configures workspace-scoped subscription billing, Credits wallet ledger,
 * multi-driver checkout/portal routing, and webhook processing.
 * Call `BillingModule.forRoot(...)` / `forRootAsync(...)` once in `AppModule`,
 * and import `BillingModule` directly in feature modules injecting billing services.
 */
@Module({ imports: [BillingCoreModule], exports: [BillingCoreModule] })
export class BillingModule extends ConfigurableModuleClass {}
