import { Cron } from "@nest-boot/schedule";
import { Injectable } from "@nestjs/common";

import { BillingCreditService } from "../services/billing-credit.service.js";

/**
 * Distributed hourly schedule writing off expired active `BillingCreditGrant` buckets
 * and recording immutable `EXPIRE` transactions in `BillingCreditTransaction`.
 */
@Injectable()
export class BillingCreditExpirationScheduler {
  /**
   * Creates a BillingCreditExpirationScheduler instance.
   * @param billingCreditService - Transactional Credits ledger service.
   */
  constructor(private readonly billingCreditService: BillingCreditService) {}

  /**
   * Sweeps active grants whose `expiresAt` has passed and writes `EXPIRE` ledger entries.
   */
  @Cron("0 * * * *", {
    timezone: "UTC",
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async expireDueCreditGrants(): Promise<void> {
    await this.billingCreditService.expireDueGrants();
  }
}
