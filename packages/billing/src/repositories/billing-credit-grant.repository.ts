import { LockMode, QueryOrder } from "@mikro-orm/core";
import { EntityRepository, Repository } from "@nest-boot/database";

import { BillingCreditGrant } from "../entities/billing-credit-grant.entity.js";
import { BillingCreditGrantStatus } from "../enums/billing-credit-grant-status.enum.js";

/** Persistence repository for `BillingCreditGrant` entities. */
@Repository(BillingCreditGrant)
export class BillingCreditGrantRepository extends EntityRepository<BillingCreditGrant> {
  /**
   * Loads all non-expired active grants with remaining balance in strict FEFO priority order
   * (`priority ASC, expiresAt ASC NULLS LAST, createdAt ASC, id ASC`), acquiring `FOR UPDATE` locks.
   * @param workspaceId - Workspace UUIDv7 identifier.
   * @param now - Reference UTC timestamp used to filter out expired buckets.
   * @returns Ordered list of locked consumable grant buckets.
   */
  async findConsumableForUpdate(
    workspaceId: string,
    now: Date,
  ): Promise<BillingCreditGrant[]> {
    return await this.find(
      {
        workspace: workspaceId,
        status: BillingCreditGrantStatus.ACTIVE,
        remainingAmount: { $gt: 0n },
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      },
      {
        orderBy: [
          { priority: QueryOrder.ASC },
          { expiresAt: QueryOrder.ASC_NULLS_LAST },
          { createdAt: QueryOrder.ASC },
          { id: QueryOrder.ASC },
        ],
        lockMode: LockMode.PESSIMISTIC_WRITE,
      },
    );
  }

  /**
   * Finds distinct workspace IDs holding active grants whose `expiresAt` has passed.
   * Intended for root/scheduler contexts before entering per-workspace RLS forks.
   * @param now - Expiration cutoff timestamp in UTC.
   * @param limit - Maximum number of workspaces to return in one batch.
   * @returns Distinct workspace UUID strings requiring expiration settlement.
   */
  async findWorkspaceIdsWithDueGrants(
    now: Date,
    limit = 100,
  ): Promise<string[]> {
    const due = await this.find(
      {
        status: BillingCreditGrantStatus.ACTIVE,
        remainingAmount: { $gt: 0n },
        expiresAt: { $ne: null, $lte: now },
      },
      {
        orderBy: { expiresAt: QueryOrder.ASC },
        limit,
      },
    );

    const workspaceIds = new Set<string>();
    for (const grant of due) {
      workspaceIds.add(grant.workspace.id);
    }
    return [...workspaceIds];
  }
}
