import { EntityManager } from "@mikro-orm/core";
import { Logger } from "@nest-boot/logger";
import { Injectable } from "@nestjs/common";

import { BILLING_GRANT_PRIORITY } from "../billing.constants.js";
import type { BillingOrder } from "../entities/billing-order.entity.js";
import { BillingCreditGrantSource } from "../enums/billing-credit-grant-source.enum.js";
import { BillingOrderStatus } from "../enums/billing-order-status.enum.js";
import { BillingOrderType } from "../enums/billing-order-type.enum.js";
import type { NormalizedPaymentRefundedEvent } from "../interfaces/normalized-payment-refunded-event.interface.js";
import type { NormalizedPaymentSucceededEvent } from "../interfaces/normalized-payment-succeeded-event.interface.js";
import { BillingOrderRepository } from "../repositories/billing-order.repository.js";
import { BillingCatalogService } from "./billing-catalog.service.js";
import { BillingCreditService } from "./billing-credit.service.js";
import { BillingCustomerService } from "./billing-customer.service.js";

/**
 * Atomically fulfills verified `payment.succeeded` and `payment.refunded` webhook events
 * against local `BillingOrder` records and workspace Credits wallets.
 */
@Injectable()
export class BillingOrderFulfillmentService {
  /**
   * Creates a BillingOrderFulfillmentService instance.
   * @param em - Contextual MikroORM EntityManager.
   * @param logger - Structured request-scoped logger.
   * @param billingCatalogService - Subscription plans and top-up packs catalog service.
   * @param billingCustomerService - External customer mapping service.
   * @param billingCreditService - Transactional Credits ledger service.
   * @param billingOrderRepository - Repository for `BillingOrder`.
   */
  constructor(
    private readonly em: EntityManager,
    private readonly logger: Logger,
    private readonly billingCatalogService: BillingCatalogService,
    private readonly billingCustomerService: BillingCustomerService,
    private readonly billingCreditService: BillingCreditService,
    private readonly billingOrderRepository: BillingOrderRepository,
  ) {}

  /**
   * Fulfills a normalized `payment.succeeded` webhook event, updating the matching `BillingOrder`
   * and idempotently granting purchased fixed-pack or dynamic custom-amount Credits.
   * @param driverName - Billing driver identifier.
   * @param event - Normalized payment completion event.
   * @returns Updated `BillingOrder`, or `null` if no matching order was found.
   */
  async applyPaymentSucceeded(
    driverName: string,
    event: NormalizedPaymentSucceededEvent,
  ): Promise<BillingOrder | null> {
    return await this.em.transactional(async () => {
      const order = await this.locateOrder(driverName, {
        orderId: event.orderId,
        externalSessionId: event.externalSessionId,
        externalPaymentId: event.externalPaymentId,
      });

      if (!order) {
        this.logger.warn(
          "Ignored payment.succeeded without matching local order",
          {
            driver: driverName,
            externalEventId: event.externalEventId,
            externalPaymentId: event.externalPaymentId,
          },
        );
        return null;
      }

      const workspaceId = order.workspace.id;

      if (event.externalCustomerId) {
        await this.billingCustomerService.upsertCustomer({
          workspaceId,
          driver: driverName,
          externalCustomerId: event.externalCustomerId,
          email: event.customerEmail ?? null,
        });
      }

      order.status = BillingOrderStatus.PAID;
      order.externalPaymentId = event.externalPaymentId;
      if (event.externalSessionId) {
        order.externalSessionId ??= event.externalSessionId;
      }
      if (event.currency) {
        order.currency = event.currency.toUpperCase();
      }
      if (event.amount !== undefined) {
        order.amount = BigInt(event.amount);
      }
      if (event.taxAmount !== undefined) {
        order.taxAmount = BigInt(event.taxAmount);
      }
      if (event.invoiceUrl) {
        order.invoiceUrl = event.invoiceUrl;
      }
      const paidAt = order.paidAt ?? new Date(event.occurredAt);
      order.paidAt = paidAt;
      if (event.providerMetadata) {
        order.providerMetadata = {
          ...order.providerMetadata,
          ...event.providerMetadata,
        };
      }
      await this.em.flush();

      if (order.type === BillingOrderType.TOP_UP) {
        const customAtomicRaw = order.providerMetadata.customAtomicCredits;
        if (typeof customAtomicRaw === "string") {
          const expiresDaysRaw = order.providerMetadata.customExpiresInDays;
          const expiresInDays =
            typeof expiresDaysRaw === "number"
              ? expiresDaysRaw
              : expiresDaysRaw === null
                ? null
                : this.billingCatalogService.defaultTopUpExpiresInDays;
          const expiresAt =
            expiresInDays !== null
              ? new Date(paidAt.getTime() + expiresInDays * 86_400_000)
              : null;
          const priority =
            typeof order.providerMetadata.customPriority === "number"
              ? order.providerMetadata.customPriority
              : BILLING_GRANT_PRIORITY.TOP_UP;

          await this.billingCreditService.grant({
            workspaceId,
            amount: BigInt(customAtomicRaw),
            source: BillingCreditGrantSource.TOP_UP,
            priority,
            expiresAt,
            order,
            idempotencyKey: `topup:${order.id}`,
            description: "Custom Credits top-up",
            metadata: {
              topUpPackKey: "$custom",
              driver: driverName,
              externalPaymentId: event.externalPaymentId,
            },
          });
          return order;
        }

        const pack = this.billingCatalogService.findTopUpPack(order.itemKey);
        if (!pack) {
          this.logger.error(
            "Paid top-up order references an unknown topUpPack catalog key",
            { orderId: order.id, itemKey: order.itemKey },
          );
          return order;
        }

        const expiresInDays =
          pack.expiresInDays === undefined
            ? this.billingCatalogService.defaultTopUpExpiresInDays
            : pack.expiresInDays;

        const expiresAt =
          expiresInDays !== null
            ? new Date(paidAt.getTime() + expiresInDays * 86_400_000)
            : null;

        await this.billingCreditService.grant({
          workspaceId,
          amount: this.billingCatalogService.toAtomic(pack.credits),
          source: BillingCreditGrantSource.TOP_UP,
          priority: pack.priority ?? BILLING_GRANT_PRIORITY.TOP_UP,
          expiresAt,
          order,
          idempotencyKey: `topup:${order.id}`,
          description: `${pack.name} top-up`,
          metadata: {
            topUpPackKey: pack.key,
            driver: driverName,
            externalPaymentId: event.externalPaymentId,
          },
        });
      }

      return order;
    });
  }

  /**
   * Processes a normalized `payment.refunded` webhook event, updating order status and
   * revoking remaining unconsumed Credits on full top-up refunds.
   * @param driverName - Billing driver identifier.
   * @param event - Normalized refund event.
   * @returns Updated `BillingOrder`, or `null` if no matching order was found.
   */
  async applyPaymentRefunded(
    driverName: string,
    event: NormalizedPaymentRefundedEvent,
  ): Promise<BillingOrder | null> {
    return await this.em.transactional(async () => {
      const order = await this.locateOrder(driverName, {
        orderId: event.orderId,
        externalPaymentId: event.externalPaymentId,
      });

      if (!order) {
        this.logger.warn(
          "Ignored payment.refunded without matching local order",
          {
            driver: driverName,
            externalEventId: event.externalEventId,
            externalPaymentId: event.externalPaymentId,
          },
        );
        return null;
      }

      order.status = event.isFullRefund
        ? BillingOrderStatus.REFUNDED
        : BillingOrderStatus.PARTIALLY_REFUNDED;
      order.refundedAt = new Date(event.occurredAt);
      if (event.providerMetadata) {
        order.providerMetadata = {
          ...order.providerMetadata,
          ...event.providerMetadata,
        };
      }
      await this.em.flush();

      if (order.type === BillingOrderType.TOP_UP && event.isFullRefund) {
        await this.billingCreditService.revokeOrderGrants(
          order.workspace.id,
          order.id,
          "Top-up order refunded.",
        );
      }

      return order;
    });
  }

  private async locateOrder(
    driverName: string,
    keys: {
      orderId?: string;
      externalSessionId?: string;
      externalPaymentId?: string;
    },
  ): Promise<BillingOrder | null> {
    if (keys.orderId) {
      const byId = await this.billingOrderRepository.findOne({
        id: keys.orderId,
      });
      if (byId) {
        return byId;
      }
    }
    if (keys.externalSessionId) {
      const bySession = await this.billingOrderRepository.findOne({
        driver: driverName,
        externalSessionId: keys.externalSessionId,
      });
      if (bySession) {
        return bySession;
      }
    }
    if (keys.externalPaymentId) {
      const byPayment = await this.billingOrderRepository.findOne({
        driver: driverName,
        externalPaymentId: keys.externalPaymentId,
      });
      if (byPayment) {
        return byPayment;
      }
    }
    return null;
  }
}
