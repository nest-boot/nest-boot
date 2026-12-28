import { EntityManager } from "@mikro-orm/core";
import { BadRequestException, Injectable } from "@nestjs/common";

import { BILLING_GRANT_PRIORITY } from "../billing.constants.js";
import type { BillingCreditGrant } from "../entities/billing-credit-grant.entity.js";
import { BillingCreditGrantSource } from "../enums/billing-credit-grant-source.enum.js";
import { BillingCreditGrantStatus } from "../enums/billing-credit-grant-status.enum.js";
import { BillingCreditTransactionType } from "../enums/billing-credit-transaction-type.enum.js";
import { BillingInsufficientCreditsError } from "../errors/billing-insufficient-credits.error.js";
import type { AdjustCreditsParams } from "../interfaces/adjust-credits-params.interface.js";
import type { AdjustCreditsResult } from "../interfaces/adjust-credits-result.interface.js";
import type { ConsumeCreditsParams } from "../interfaces/consume-credits-params.interface.js";
import type { ConsumeCreditsResult } from "../interfaces/consume-credits-result.interface.js";
import type { CreditAllocation } from "../interfaces/credit-allocation.interface.js";
import type { GrantCreditsParams } from "../interfaces/grant-credits-params.interface.js";
import { BillingCreditGrantRepository } from "../repositories/billing-credit-grant.repository.js";
import { BillingCreditTransactionRepository } from "../repositories/billing-credit-transaction.repository.js";
import { allocateCreditsFromGrants } from "../utils/allocate-credits-from-grants.util.js";
import { BillingCreditSettlementService } from "./billing-credit-settlement.service.js";
import { BillingWalletService } from "./billing-wallet.service.js";

/**
 * Transactional workspace Credits ledger service enforcing FEFO bucket deduction,
 * idempotent grants and debits, expiration write-offs, and refund reversals.
 */
@Injectable()
export class BillingCreditService {
  /**
   * Creates a BillingCreditService instance.
   * @param em - Contextual MikroORM EntityManager.
   * @param billingWalletService - Wallet balance and locking service.
   * @param billingCreditSettlementService - Grant expiration and refund settlement service.
   * @param billingCreditGrantRepository - Repository for `BillingCreditGrant`.
   * @param billingCreditTransactionRepository - Repository for `BillingCreditTransaction`.
   */
  constructor(
    private readonly em: EntityManager,
    private readonly billingWalletService: BillingWalletService,
    private readonly billingCreditSettlementService: BillingCreditSettlementService,
    private readonly billingCreditGrantRepository: BillingCreditGrantRepository,
    private readonly billingCreditTransactionRepository: BillingCreditTransactionRepository,
  ) {}

  /**
   * Returns the real-time available atomic Credits balance for a workspace (excluding expired grants).
   * @param workspaceId - Workspace UUIDv7 identifier.
   * @param now - Optional reference UTC timestamp.
   * @returns Available atomic Credit units.
   */
  async getBalance(
    workspaceId: string,
    now: Date = new Date(),
  ): Promise<bigint> {
    return await this.billingWalletService.getAvailableBalance(
      workspaceId,
      now,
    );
  }

  /**
   * Checks whether a workspace currently holds at least `requiredAmount` spendable atomic Credits.
   * @param workspaceId - Workspace UUIDv7 identifier.
   * @param requiredAmount - Minimum required atomic Credits (`>= 0n`).
   * @param now - Optional reference UTC timestamp.
   * @returns `true` when available balance is at least `requiredAmount` (and strictly `> 0n` when `requiredAmount === 0n`).
   */
  async check(
    workspaceId: string,
    requiredAmount = 1n,
    now: Date = new Date(),
  ): Promise<boolean> {
    if (requiredAmount < 0n) {
      throw new BadRequestException(
        "Required credit amount cannot be negative.",
      );
    }
    const available = await this.getBalance(workspaceId, now);
    return requiredAmount === 0n ? available > 0n : available >= requiredAmount;
  }

  /**
   * Asserts that a workspace has at least `requiredAmount` spendable atomic Credits.
   * @param workspaceId - Workspace UUIDv7 identifier.
   * @param requiredAmount - Required atomic Credits.
   * @param now - Optional reference UTC timestamp.
   * @throws {BillingInsufficientCreditsError} When available Credits are below `requiredAmount`.
   */
  async assertSufficientCredits(
    workspaceId: string,
    requiredAmount = 1n,
    now: Date = new Date(),
  ): Promise<void> {
    const available = await this.getBalance(workspaceId, now);
    const needed = requiredAmount <= 0n ? 1n : requiredAmount;
    if (available < needed) {
      throw new BillingInsufficientCreditsError(
        needed,
        available > 0n ? available : 0n,
      );
    }
  }

  /**
   * Idempotently grants a new Credits bucket to a workspace wallet inside a locked transaction.
   * Automatically offsets any prior negative overdraft balance so ledger totals always reconcile.
   * @param params - Credit grant parameters.
   * @returns Created (or previously deduplicated) `BillingCreditGrant` entity.
   */
  async grant(params: GrantCreditsParams): Promise<BillingCreditGrant> {
    if (params.amount <= 0n) {
      throw new BadRequestException(
        "Credit grant amount must be strictly greater than zero.",
      );
    }
    const idempotencyKey = params.idempotencyKey.trim();
    if (!idempotencyKey) {
      throw new BadRequestException(
        "Credit grant idempotencyKey must be a non-empty string.",
      );
    }

    return await this.em.transactional(async () => {
      const wallet = await this.billingWalletService.ensureAndLockWallet(
        params.workspaceId,
      );

      await this.billingCreditSettlementService.settleDueGrantsInTransaction(
        wallet,
        new Date(),
      );

      const existing = await this.billingCreditGrantRepository.findOne({
        idempotencyKey,
      });
      if (existing) {
        return existing;
      }

      const currentBalance: bigint = wallet.creditBalance;
      const priorDebt = currentBalance < 0n ? -currentBalance : 0n;
      const absorbedDebt =
        priorDebt > 0n
          ? priorDebt < params.amount
            ? priorDebt
            : params.amount
          : 0n;
      const remainingAmount = params.amount - absorbedDebt;

      const priority =
        params.priority ?? this.defaultPriorityForSource(params.source);

      const grant = this.billingCreditGrantRepository.create({
        workspace: params.workspaceId,
        source: params.source,
        status:
          remainingAmount === 0n
            ? BillingCreditGrantStatus.EXHAUSTED
            : BillingCreditGrantStatus.ACTIVE,
        priority,
        initialAmount: params.amount,
        remainingAmount,
        expiresAt: params.expiresAt ?? null,
        order: params.order ?? null,
        subscription: params.subscription ?? null,
        idempotencyKey,
        metadata: params.metadata ?? {},
      });
      this.em.persist(grant);

      wallet.creditBalance += params.amount;
      wallet.lifetimeGranted += params.amount;

      const tx = this.billingCreditTransactionRepository.create({
        workspace: params.workspaceId,
        actor: params.actor ?? null,
        type: BillingCreditTransactionType.GRANT,
        delta: params.amount,
        balanceAfter: wallet.creditBalance,
        grant,
        order: params.order ?? null,
        subscription: params.subscription ?? null,
        idempotencyKey: `grant:${idempotencyKey}`,
        description: params.description ?? null,
        metadata: {
          ...(params.metadata ?? {}),
          source: params.source,
          ...(absorbedDebt > 0n
            ? { absorbedOverdraftAmount: absorbedDebt.toString() }
            : {}),
        },
      });
      this.em.persist(tx);
      await this.em.flush();

      return grant;
    });
  }

  /**
   * Deducts Credits from a workspace wallet in strict priority + FEFO order inside a locked transaction.
   * Writes a single aggregated immutable `CONSUME` transaction with per-grant `allocations` metadata.
   * @param params - Credit deduction parameters.
   * @returns Transaction record, updated balance, per-grant allocations, and deduplication flag.
   * @throws {BillingInsufficientCreditsError} When `allowOverdraft` is `false` and balance is insufficient.
   */
  async consume(params: ConsumeCreditsParams): Promise<ConsumeCreditsResult> {
    if (params.amount <= 0n) {
      throw new BadRequestException(
        "Consumed credit amount must be strictly greater than zero.",
      );
    }
    const trimmedKey = params.idempotencyKey?.trim();
    const idempotencyKey =
      trimmedKey !== undefined && trimmedKey.length > 0 ? trimmedKey : null;
    const allowOverdraft = params.allowOverdraft !== false;

    return await this.em.transactional(async () => {
      const now = new Date();
      const wallet = await this.billingWalletService.ensureAndLockWallet(
        params.workspaceId,
      );

      await this.billingCreditSettlementService.settleDueGrantsInTransaction(
        wallet,
        now,
      );

      if (idempotencyKey) {
        const existingTx =
          await this.billingCreditTransactionRepository.findOne({
            workspace: params.workspaceId,
            idempotencyKey,
          });
        if (existingTx) {
          const savedAllocations = Array.isArray(
            existingTx.metadata.allocations,
          )
            ? (existingTx.metadata.allocations as CreditAllocation[])
            : [];
          const savedOverdraft =
            typeof existingTx.metadata.overdraftAmount === "string"
              ? BigInt(existingTx.metadata.overdraftAmount)
              : 0n;
          return {
            transaction: existingTx,
            balanceAfter: existingTx.balanceAfter,
            allocations: savedAllocations,
            overdraftAmount: savedOverdraft,
            deduplicated: true,
          };
        }
      }

      if (!allowOverdraft && wallet.creditBalance < params.amount) {
        throw new BillingInsufficientCreditsError(
          params.amount,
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
        params.amount,
      );

      if (!allowOverdraft && remainingToDeduct > 0n) {
        throw new BillingInsufficientCreditsError(
          params.amount,
          params.amount - remainingToDeduct,
        );
      }

      const overdraftAmount = remainingToDeduct;
      wallet.creditBalance -= params.amount;
      wallet.lifetimeConsumed += params.amount;

      const singleGrantId =
        allocations.length === 1 && overdraftAmount === 0n
          ? allocations[0].grantId
          : null;

      const tx = this.billingCreditTransactionRepository.create({
        workspace: params.workspaceId,
        actor: params.actor ?? null,
        type: BillingCreditTransactionType.CONSUME,
        delta: -params.amount,
        balanceAfter: wallet.creditBalance,
        grant: singleGrantId,
        idempotencyKey,
        description: params.description ?? null,
        metadata: {
          ...(params.metadata ?? {}),
          allocations,
          ...(overdraftAmount > 0n
            ? { overdraftAmount: overdraftAmount.toString() }
            : {}),
        },
      });
      this.em.persist(tx);
      await this.em.flush();

      return {
        transaction: tx,
        balanceAfter: wallet.creditBalance,
        allocations,
        overdraftAmount,
        deduplicated: false,
      };
    });
  }

  /**
   * Applies an idempotent signed administrative Credits adjustment (`ADJUST` transaction)
   * while preserving wallet, active grant bucket, and ledger sum invariants.
   * @param params - Signed adjustment delta, idempotency key, and optional actor/reason.
   * @returns Recorded transaction, updated balance, created grant (when `delta > 0n`), and allocations.
   * @throws {BadRequestException} When `delta === 0n` or `idempotencyKey` is empty.
   * @throws {BillingInsufficientCreditsError} When `delta < 0n`, `allowOverdraft` is not `true`, and balance is insufficient.
   */
  async adjust(params: AdjustCreditsParams): Promise<AdjustCreditsResult> {
    return await this.billingCreditSettlementService.adjustCredits(params);
  }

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
    return await this.billingCreditSettlementService.revokeOrderGrants(
      workspaceId,
      orderId,
      reason,
    );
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
    return await this.billingCreditSettlementService.expireDueGrants(
      now,
      workspaceBatchLimit,
    );
  }

  private defaultPriorityForSource(source: BillingCreditGrantSource): number {
    switch (source) {
      case BillingCreditGrantSource.SUBSCRIPTION:
        return BILLING_GRANT_PRIORITY.SUBSCRIPTION;
      case BillingCreditGrantSource.BONUS:
        return BILLING_GRANT_PRIORITY.BONUS;
      case BillingCreditGrantSource.MANUAL:
        return BILLING_GRANT_PRIORITY.MANUAL;
      case BillingCreditGrantSource.TOP_UP:
      default:
        return BILLING_GRANT_PRIORITY.TOP_UP;
    }
  }
}
