import type { BaseQueue } from "@nest-boot/queue";

import type { BillingCatalogOptions } from "./billing-catalog-options.interface.js";
import type { BillingCreditOptions } from "./billing-credit-options.interface.js";

/** Runtime configuration passed to `BillingModule.forRoot` / `forRootAsync`. */
export interface BillingModuleOptions {
  /** Default driver name used when callers omit `driver` (defaults to the first registered driver module). */
  readonly defaultDriver?: string;
  /** Credit unit and atomic precision configuration. */
  readonly credit?: BillingCreditOptions;
  /** Subscription plans and prepaid top-up packs catalog. */
  readonly catalog?: BillingCatalogOptions;
  /** Optional BullMQ worker options for the `billing` webhook queue. */
  readonly queue?: ConstructorParameters<typeof BaseQueue>[0];
}
