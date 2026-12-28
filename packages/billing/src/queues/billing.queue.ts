import { BaseQueue, Queue } from "@nest-boot/queue";
import { Inject } from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "../billing.constants.js";
import type { ResolvedBillingModuleOptions } from "../interfaces/resolved-billing-module-options.interface.js";

/** BullMQ queue consuming normalized payment and subscription webhook events. */
@Queue("billing")
export class BillingQueue extends BaseQueue {
  /**
   * Creates a BillingQueue instance.
   * @param options - Resolved billing module options.
   */
  constructor(
    @Inject(MODULE_OPTIONS_TOKEN) options: ResolvedBillingModuleOptions,
  ) {
    super(options.queue);
  }
}
