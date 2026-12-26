import { AuthModule } from "@nest-boot/auth";
import { ConfigModule } from "@nest-boot/config";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { LoggerModule } from "@nest-boot/logger";
import { QueueModule } from "@nest-boot/queue";
import { RequestContextModule } from "@nest-boot/request-context";
import { ScheduleModule } from "@nest-boot/schedule";
import { ValidatorModule } from "@nest-boot/validator";
import { Module } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import {
  BASE_MODULE_OPTIONS_TOKEN,
  MODULE_OPTIONS_TOKEN,
} from "./billing.constants.js";
import { BillingDriverRegistry } from "./billing-driver.registry.js";
import { BillingCreditGrantSource } from "./enums/billing-credit-grant-source.enum.js";
import { BillingCreditGrantStatus } from "./enums/billing-credit-grant-status.enum.js";
import { BillingCreditTransactionType } from "./enums/billing-credit-transaction-type.enum.js";
import { BillingOrderStatus } from "./enums/billing-order-status.enum.js";
import { BillingOrderType } from "./enums/billing-order-type.enum.js";
import { BillingSubscriptionStatus } from "./enums/billing-subscription-status.enum.js";
import type { BillingModuleOptions } from "./interfaces/billing-module-options.interface.js";
import { ProcessBillingWebhookJob } from "./jobs/process-billing-webhook.job.js";
import { ProcessBillingWebhookProcessor } from "./processors/process-billing-webhook.processor.js";
import { BillingQueue } from "./queues/billing.queue.js";
import { BillingCreditGrantRepository } from "./repositories/billing-credit-grant.repository.js";
import { BillingCreditTransactionRepository } from "./repositories/billing-credit-transaction.repository.js";
import { BillingCustomerRepository } from "./repositories/billing-customer.repository.js";
import { BillingOrderRepository } from "./repositories/billing-order.repository.js";
import { BillingSubscriptionRepository } from "./repositories/billing-subscription.repository.js";
import { BillingWalletRepository } from "./repositories/billing-wallet.repository.js";
import { BillingCreditExpirationScheduler } from "./schedulers/billing-credit-expiration.scheduler.js";
import { BillingService } from "./services/billing.service.js";
import { BillingCatalogService } from "./services/billing-catalog.service.js";
import { BillingCheckoutService } from "./services/billing-checkout.service.js";
import { BillingConnectionService } from "./services/billing-connection.service.js";
import { BillingCreditService } from "./services/billing-credit.service.js";
import { BillingCreditSettlementService } from "./services/billing-credit-settlement.service.js";
import { BillingCustomerService } from "./services/billing-customer.service.js";
import { BillingOrderFulfillmentService } from "./services/billing-order-fulfillment.service.js";
import { BillingSubscriptionService } from "./services/billing-subscription.service.js";
import { BillingWalletService } from "./services/billing-wallet.service.js";
import { BillingWebhookService } from "./services/billing-webhook.service.js";
import { resolveBillingOptions } from "./utils/resolve-billing-options.util.js";

/**
 * Singleton core module hosting workspace billing entities, driver registry,
 * transactional Credits ledger, webhook queue worker, and expiration scheduler.
 */
@Module({
  imports: [
    ConfigModule,
    DiscoveryModule,
    LoggerModule,
    AuthModule,
    RequestContextModule,
    GraphQLModule.forFeature({
      enums: [
        BillingCreditGrantSource,
        BillingCreditGrantStatus,
        BillingCreditTransactionType,
        BillingOrderStatus,
        BillingOrderType,
        BillingSubscriptionStatus,
      ],
    }),
    GraphQLConnectionModule,
    QueueModule,
    ScheduleModule,
    ValidatorModule,
    DatabaseModule,
  ],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: BillingModuleOptions) =>
        resolveBillingOptions(options),
    },
    BillingDriverRegistry,
    BillingWalletRepository,
    BillingCustomerRepository,
    BillingOrderRepository,
    BillingSubscriptionRepository,
    BillingCreditGrantRepository,
    BillingCreditTransactionRepository,
    BillingQueue,
    ProcessBillingWebhookJob,
    ProcessBillingWebhookProcessor,
    BillingCreditExpirationScheduler,
    BillingCatalogService,
    BillingCustomerService,
    BillingWalletService,
    BillingCreditSettlementService,
    BillingCreditService,
    BillingSubscriptionService,
    BillingOrderFulfillmentService,
    BillingCheckoutService,
    BillingConnectionService,
    BillingWebhookService,
    BillingService,
  ],
  exports: [
    BillingCatalogService,
    BillingCustomerService,
    BillingWalletService,
    BillingCreditSettlementService,
    BillingCreditService,
    BillingSubscriptionService,
    BillingOrderFulfillmentService,
    BillingCheckoutService,
    BillingConnectionService,
    BillingWebhookService,
    BillingService,
  ],
})
export class BillingCoreModule {}
