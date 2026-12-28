import { EntityManager, LockMode, QueryOrder } from "@mikro-orm/core";
import { BadRequestException, Injectable } from "@nestjs/common";

import { BILLING_GRANT_PRIORITY } from "../billing.constants.js";
import type { BillingWallet } from "../entities/billing-wallet.entity.js";
import { BillingCreditGrantSource } from "../enums/billing-credit-grant-source.enum.js";
import { BillingCreditGrantStatus } from "../enums/billing-credit-grant-status.enum.js";
import { BillingCreditTransactionType } from "../enums/billing-credit-transaction-type.enum.js";
import { BillingInsufficientCreditsError } from "../errors/billing-insufficient-credits.error.js";
import type { AdjustCreditsParams } from "../interfaces/adjust-credits-params.interface.js";
import type { AdjustCreditsResult } from "../interfaces/adjust-credits-result.interface.js";
import type { CreditAllocation } from "../interfaces/credit-allocation.interface.js";
import { BillingCreditGrantRepository } from "../repositories/billing-credit-grant.repository.js";
import { BillingCreditTransactionRepository } from "../repositories/billing-credit-transaction.repository.js";
import { allocateCreditsFromGrants } from "../utils/allocate-credits-from-grants.util.js";
import { BillingWalletService } from "./billing-wallet.service.js";

/**
 * Settles expired `BillingCreditGrant` buckets and revokes unconsumed Credits on refunded orders
 * inside pessimistically locked wallet transactions.
 */
@Injectable()
export class BillingCreditSettlementService {
  /**
   * Creates a BillingCreditSettlementService instance.
   * @param em - Contextual MikroORM EntityManager.
   * @param billingWalletService - Wallet balance and locking service.
   * @param billingCreditGrantRepository - Repository for `BillingCreditGrant`.
   * @param billingCreditTransactionRepository - Repository for `BillingCreditTransaction`.
   */
  constructor(
    private readonly em: EntityManager,
    private readonly billingWalletService: BillingWalletService,
    private readonly billingCreditGrantRepository: BillingCreditGrantRepository,
    private readonly billingCreditTransactionRepository: BillingCreditTransactionRepository,
  ) {}

  /**
   * Revokes remaining unconsumed Credits from grants issued by a refunded order.
   * @param workspaceId - Workspace UUIDv7 identifier.
   * @param orderId - Refunded `BillingOrder` UUIDv7 identifier.
   * @param reason - Optional refund description stored on the ledger entry.
   * @returns Total atomic Credit units revoked across matching grants.
   */
  async revokeOrderGrants(
    workspaceId: string,
    orderId: string,
    reason?: string,
  ): Promise<bigint> {
    return await this.em.transactional(async () => {
      const wallet =
        await this.billingWalletService.ensureAndLockWallet(workspaceId);

      const grants = await this.billingCreditGrantRepository.find(
        {
          workspace: workspaceId,
          order: { id: orderId },
          status: BillingCreditGrantStatus.ACTIVE,
          remainingAmount: { $gt: 0n },
        },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      );

      let totalRevoked = 0n;
      for (const grant of grants) {
        const amount = grant.remainingAmount;
        grant.remainingAmount = 0n;
        grant.status = BillingCreditGrantStatus.REVOKED;
        wallet.creditBalance -= amount;
        totalRevoked += amount;

        const tx = this.billingCreditTransactionRepository.create({
          workspace: workspaceId,
          type: BillingCreditTransactionType.REFUND,
          delta: -amount,
          balanceAfter: wallet.creditBalance,
          grant,
          order: orderId,
          idempotencyKey: `refund:grant:${grant.id}`,
          description: reason ?? "Credits revoked due to order refund.",
          metadata: { orderId },
        });
        this.em.persist(tx);
      }

      if (totalRevoked > 0n) {
        await this.em.flush();
      }
      return totalRevoked;
    });
  }

  /**
   * Settles expired active grants across workspaces and writes immutable `EXPIRE` transactions.
   * @param now - Expiration cutoff timestamp in UTC (defaults to current time).
   * @param workspaceBatchLimit - Maximum distinct workspaces to process per sweep.
   * @returns Number of expired grants written off.
   */
  async expireDueGrants(
    now: Date = new Date(),
    workspaceBatchLimit = 100,
  ): Promise<number> {
    const workspaceIds =
      await this.billingCreditGrantRepository.findWorkspaceIdsWithDueGrants(
        now,
        workspaceBatchLimit,
      );

    let expiredCount = 0;
    for (const workspaceId of workspaceIds) {
      expiredCount += await this.em.transactional(async () => {
        const wallet =
          await this.billingWalletService.ensureAndLockWallet(workspaceId);
        return await this.settleDueGrantsInTransaction(wallet, now);
      });
    }
    return expiredCount;
  }

  /**
   * Writes off expired active grants for an already-locked workspace wallet inside an open transaction.
   * @param wallet - Locked `BillingWallet` entity.
   * @param now - Expiration cutoff timestamp in UTC.
   * @returns Number of expired grants written off.
   */
  async settleDueGrantsInTransaction(
    wallet: BillingWallet,
    now: Date,
  ): Promise<number> {
    const dueGrants = await this.billingCreditGrantRepository.find(
      {
        workspace: wallet.workspace.id,
        status: BillingCreditGrantStatus.ACTIVE,
        remainingAmount: { $gt: 0n },
        expiresAt: { $ne: null, $lte: now },
      },
      {
        orderBy: [{ expiresAt: QueryOrder.ASC }, { id: QueryOrder.ASC }],
        lockMode: LockMode.PESSIMISTIC_WRITE,
      },
    );

    for (const grant of dueGrants) {
      const writeOff = grant.remainingAmount;
      grant.remainingAmount = 0n;
      grant.status = BillingCreditGrantStatus.EXPIRED;
      wallet.creditBalance -= writeOff;

      const tx = this.billingCreditTransactionRepository.create({
        workspace: wallet.workspace.id,
        type: BillingCreditTransactionType.EXPIRE,
        delta: -writeOff,
        balanceAfter: wallet.creditBalance,
        grant,
        idempotencyKey: `expire:grant:${grant.id}`,
        description: "Remaining grant Credits expired.",
        metadata: {
          expiredAt: grant.expiresAt?.toISOString() ?? now.toISOString(),
        },
      });
      this.em.persist(tx);
    }

    if (dueGrants.length > 0) {
      await this.em.flush();
    }
    return dueGrants.length;
  }

  /**
   * Applies an idempotent signed administrative Credits adjustment (`ADJUST` transaction)
   * while preserving wallet, active grant bucket, and ledger sum invariants.
   * @param params - Signed adjustment delta, idempotency key, and optional actor/reason.
   * @returns Recorded transaction, updated balance, created grant (when `delta > 0n`), and allocations.
   * @throws {BadRequestException} When `delta === 0n` or `idempotencyKey` is empty.
   * @throws {BillingInsufficientCreditsError} When `delta < 0n`, `allowOverdraft` is not `true`, and balance is insufficient.
   */
  async adjustCredits(
    params: AdjustCreditsParams,
  ): Promise<AdjustCreditsResult> {
    if (params.delta === 0n) {
      throw new BadRequestException(
        "Credit adjustment delta must be non-zero.",
      );
    }
    const rawKey = params.idempotencyKey.trim();
    if (!rawKey) {
      throw new BadRequestException(
        "Credit adjustment idempotencyKey must be a non-empty string.",
      );
    }
    const txIdempotencyKey = `adjust:${rawKey}`;

    return await this.em.transactional(async () => {
      const now = new Date();
      const wallet = await this.billingWalletService.ensureAndLockWallet(
        params.workspaceId,
      );
      await this.settleDueGrantsInTransaction(wallet, now);

      const existingTx = await this.billingCreditTransactionRepository.findOne({
        workspace: params.workspaceId,
        idempotencyKey: txIdempotencyKey,
      });
      if (existingTx) {
        const existingGrant = existingTx.grant
          ? await this.billingCreditGrantRepository.findOne({
              id: existingTx.grant.id,
            })
          : null;
        return {
          transaction: existingTx,
          balanceAfter: existingTx.balanceAfter,
          grant: existingGrant,
          allocations: Array.isArray(existingTx.metadata.allocations)
            ? (existingTx.metadata.allocations as CreditAllocation[])
            : [],
          overdraftAmount:
            typeof existingTx.metadata.overdraftAmount === "string"
              ? BigInt(existingTx.metadata.overdraftAmount)
              : 0n,
          deduplicated: true,
        };
      }

      if (params.delta > 0n) {
        const currentBalance: bigint = wallet.creditBalance;
        const priorDebt = currentBalance < 0n ? -currentBalance : 0n;
        const absorbedDebt =
          priorDebt > 0n
            ? priorDebt < params.delta
              ? priorDebt
              : params.delta
            : 0n;
        const remainingAmount = params.delta - absorbedDebt;
        const grant = this.billingCreditGrantRepository.create({
          workspace: params.workspaceId,
          source: BillingCreditGrantSource.MANUAL,
          status:
            remainingAmount === 0n
              ? BillingCreditGrantStatus.EXHAUSTED
              : BillingCreditGrantStatus.ACTIVE,
          priority: params.priority ?? BILLING_GRANT_PRIORITY.MANUAL,
          initialAmount: params.delta,
          remainingAmount,
          expiresAt: params.expiresAt ?? null,
          idempotencyKey: txIdempotencyKey,
          metadata: params.metadata ?? {},
        });
        this.em.persist(grant);
        wallet.creditBalance += params.delta;
        wallet.lifetimeGranted += params.delta;

        const tx = this.billingCreditTransactionRepository.create({
          workspace: params.workspaceId,
          actor: params.actor ?? null,
          type: BillingCreditTransactionType.ADJUST,
          delta: params.delta,
          balanceAfter: wallet.creditBalance,
          grant,
          idempotencyKey: txIdempotencyKey,
          description: params.description ?? null,
          metadata: {
            ...(params.metadata ?? {}),
            ...(absorbedDebt > 0n
              ? { absorbedOverdraftAmount: absorbedDebt.toString() }
              : {}),
          },
        });
        this.em.persist(tx);
        await this.em.flush();
        return {
          transaction: tx,
          balanceAfter: wallet.creditBalance,
          grant,
          allocations: [],
          overdraftAmount: 0n,
          deduplicated: false,
        };
      }

      const deductAmount = -params.delta;
      const allowOverdraft = params.allowOverdraft === true;
      if (!allowOverdraft && wallet.creditBalance < deductAmount) {
        throw new BillingInsufficientCreditsError(
          deductAmount,
          wallet.creditBalance > 0n ? wallet.creditBalance : 0n,
        );
      }

      const grants =
        await this.billingCreditGrantRepository.findConsumableForUpdate(
          params.workspaceId,
          now,
        );
      const { allocations, remainingToDeduct } = allocateCreditsFromGrants(
        grants,
        deductAmount,
      );
      if (!allowOverdraft && remainingToDeduct > 0n) {
        throw new BillingInsufficientCreditsError(
          deductAmount,
          deductAmount - remainingToDeduct,
        );
      }

      wallet.creditBalance -= deductAmount;
      const singleGrantId =
        allocations.length === 1 && remainingToDeduct === 0n
          ? allocations[0].grantId
          : null;
      const tx = this.billingCreditTransactionRepository.create({
        workspace: params.workspaceId,
        actor: params.actor ?? null,
        type: BillingCreditTransactionType.ADJUST,
        delta: params.delta,
        balanceAfter: wallet.creditBalance,
        grant: singleGrantId,
        idempotencyKey: txIdempotencyKey,
        description: params.description ?? null,
        metadata: {
          ...(params.metadata ?? {}),
          allocations,
          ...(remainingToDeduct > 0n
            ? { overdraftAmount: remainingToDeduct.toString() }
            : {}),
        },
      });
      this.em.persist(tx);
      await this.em.flush();
      return {
        transaction: tx,
        balanceAfter: wallet.creditBalance,
        grant: null,
        allocations,
        overdraftAmount: remainingToDeduct,
        deduplicated: false,
      };
    });
  }
}
