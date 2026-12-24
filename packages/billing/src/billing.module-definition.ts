import {
  ConfigurableModuleBuilder,
  createDynamicController,
  Public,
} from "@nest-boot/common";
import { createDynamicResolver } from "@nest-boot/graphql";
import {
  Controller,
  type DynamicModule,
  VERSION_NEUTRAL,
} from "@nestjs/common";

import {
  BASE_MODULE_OPTIONS_TOKEN as BILLING_BASE_OPTIONS_TOKEN,
  BILLING_WEBHOOK_MAX_BODY_BYTES,
  BILLING_WEBHOOK_PATH,
  DEFAULT_BILLING_WEBHOOK_PATH,
  DEFAULT_MAX_BILLING_WEBHOOK_BODY_BYTES,
} from "./billing.constants.js";
import { BillingCoreModule } from "./billing-core.module.js";
import { BillingWebhookController } from "./controllers/billing-webhook.controller.js";
import type { BillingModuleExtrasOptions } from "./interfaces/billing-module-extras-options.interface.js";
import type { BillingModuleOptions } from "./interfaces/billing-module-options.interface.js";
import { BillingResolver } from "./resolvers/billing.resolver.js";
import { BillingCreditGrantResolver } from "./resolvers/billing-credit-grant.resolver.js";
import { BillingOrderResolver } from "./resolvers/billing-order.resolver.js";
import { BillingSubscriptionResolver } from "./resolvers/billing-subscription.resolver.js";
import { BillingWalletResolver } from "./resolvers/billing-wallet.resolver.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<BillingModuleOptions>({
  optionsInjectionToken: BILLING_BASE_OPTIONS_TOKEN,
})
  .setClassMethodName("forRoot")
  .setExtras<BillingModuleExtrasOptions>(
    {
      webhookController: undefined,
      resolver: undefined,
    },
    (
      definition,
      { webhookController, resolver },
      optionsHost,
    ): DynamicModule => {
      optionsHost.imports = [BillingCoreModule, ...(optionsHost.imports ?? [])];

      if (webhookController !== false) {
        const {
          path = DEFAULT_BILLING_WEBHOOK_PATH,
          decorators = [Public()],
          maxBodyBytes = DEFAULT_MAX_BILLING_WEBHOOK_BODY_BYTES,
        } = webhookController ?? {};
        optionsHost.controllers = [
          ...(optionsHost.controllers ?? []),
          createDynamicController(BillingWebhookController, [
            ...decorators,
            Controller({ path, version: VERSION_NEUTRAL }),
          ]),
        ];
        optionsHost.providers = [
          ...(optionsHost.providers ?? []),
          { provide: BILLING_WEBHOOK_PATH, useValue: path },
          { provide: BILLING_WEBHOOK_MAX_BODY_BYTES, useValue: maxBodyBytes },
        ];
        optionsHost.exports = [
          ...(optionsHost.exports ?? []),
          BILLING_WEBHOOK_PATH,
        ];
      }

      if (resolver === false) {
        return definition;
      }

      return {
        ...definition,
        providers: [
          ...(definition.providers ?? []),
          createDynamicResolver(BillingResolver, resolver?.decorators),
          BillingWalletResolver,
          BillingOrderResolver,
          BillingSubscriptionResolver,
          BillingCreditGrantResolver,
        ],
      };
    },
  )
  .build({});
