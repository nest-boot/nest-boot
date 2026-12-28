import {
  EntityManager,
  LockMode,
  UniqueConstraintViolationException,
} from "@mikro-orm/core";
import { Injectable } from "@nestjs/common";

import { BillingWallet } from "../entities/billing-wallet.entity.js";
import { BillingCreditGrantStatus } from "../enums/billing-credit-grant-status.enum.js";
import { BillingCreditGrantRepository } from "../repositories/billing-credit-grant.repository.js";
import { BillingWalletRepository } from "../repositories/billing-wallet.repository.js";

/**
 * Manages workspace `BillingWallet` lifecycle, row locking, and real-time available balance queries.
 */
@Injectable()
export class BillingWalletService {
  /**
   * Creates a BillingWalletService instance.
   * @param em - Contextual MikroORM EntityManager.
   * @param billingWalletRepository - Repository for `BillingWallet`.
   * @param billingCreditGrantRepository - Repository for `BillingCreditGrant`.
   */
  constructor(
    private readonly em: EntityManager,
    private readonly billingWalletRepository: BillingWalletRepository,
    private readonly billingCreditGrantRepository: BillingCreditGrantRepository,
  ) {}

  /**
   * Ensures a `BillingWallet` row exists for the given workspace and acquires a `FOR UPDATE` row lock.
   * Uses a nested savepoint transaction on lazy creation so concurrent initializers serialize cleanly
   * while preserving Unit-of-Work lifecycle subscribers.
   * @param workspaceId - Workspace identifier.
   * @returns Pessimistically locked `BillingWallet` entity.
   */
  async ensureAndLockWallet(workspaceId: string): Promise<BillingWallet> {
    const existing =
      await this.billingWalletRepository.findLockedByWorkspace(workspaceId);
    if (existing) {
      return existing;
    }

    try {
      await this.em.transactional(async (nestedEm) => {
        const wallet = this.billingWalletRepository
          .withManager(nestedEm)
          .create({
            workspace: workspaceId,
            creditBalance: 0n,
            lifetimeGranted: 0n,
            lifetimeConsumed: 0n,
          });
        nestedEm.persist(wallet);
        await nestedEm.flush();
      });
    } catch (error) {
      if (!(error instanceof UniqueConstraintViolationException)) {
        throw error;
      }
    }

    return await this.billingWalletRepository.findOneOrFail(
      { workspace: workspaceId },
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
  }

  /**
   * Loads the `BillingWallet` for a workspace, lazily creating a zero-balance row if none exists.
   * @param workspaceId - Workspace identifier.
   * @returns Managed `BillingWallet` entity.
   */
  async getOrCreateWallet(workspaceId: string): Promise<BillingWallet> {
    const existing = await this.billingWalletRepository.findOne({
      workspace: workspaceId,
    });
    if (existing) {
      return existing;
    }

    return await this.em.transactional(async () => {
      return await this.ensureAndLockWallet(workspaceId);
    });
  }

  /**
   * Computes the workspace's real-time available Credits balance in atomic units,
   * immediately excluding any active grants whose `expiresAt` has passed even before
   * the background expiration sweep runs.
   * @param workspaceId - Workspace identifier.
   * @param now - Optional reference UTC timestamp (defaults to current time).
   * @returns Effective spendable atomic credit balance (may be negative if in overdraft).
   */
  async getAvailableBalance(
    workspaceId: string,
    now: Date = new Date(),
  ): Promise<bigint> {
    const wallet = await this.billingWalletRepository.findOne({
      workspace: workspaceId,
    });
    if (!wallet) {
      return 0n;
    }

    const unsettledExpired = await this.billingCreditGrantRepository.find({
      workspace: workspaceId,
      status: BillingCreditGrantStatus.ACTIVE,
      remainingAmount: { $gt: 0n },
      expiresAt: { $ne: null, $lte: now },
    });

    let expiredSum = 0n;
    for (const grant of unsettledExpired) {
      expiredSum += grant.remainingAmount;
    }

    return wallet.creditBalance - expiredSum;
  }
}
