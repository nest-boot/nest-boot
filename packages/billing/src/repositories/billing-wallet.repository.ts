import { LockMode } from "@mikro-orm/core";
import { EntityRepository, Repository } from "@nest-boot/database";

import { BillingWallet } from "../entities/billing-wallet.entity.js";

/** Persistence repository for `BillingWallet` entities. */
@Repository(BillingWallet)
export class BillingWalletRepository extends EntityRepository<BillingWallet> {
  /**
   * Acquires a transaction-scoped `FOR UPDATE` row lock on a workspace's `BillingWallet`.
   * Must be invoked inside an active `em.transactional(...)` boundary.
   * @param workspaceId - Target workspace identifier.
   * @returns Pessimistically locked `BillingWallet`, or `null` when not yet initialized.
   */
  async findLockedByWorkspace(
    workspaceId: string,
  ): Promise<BillingWallet | null> {
    return await this.findOne(
      { workspace: workspaceId },
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
  }
}
