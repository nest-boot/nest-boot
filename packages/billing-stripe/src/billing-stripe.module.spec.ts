import { BillingDriver } from "@nest-boot/billing";
import type { ConfigService } from "@nest-boot/config";
import { Module } from "@nestjs/common";
import { DiscoveryModule, DiscoveryService } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import Stripe from "stripe";
import { describe, expect, it } from "vitest";

import { BillingStripeModule } from "./billing-stripe.module.js";
import { StripeBillingDriver } from "./drivers/stripe-billing.driver.js";
import { resolveBillingStripeOptions } from "./utils/resolve-billing-stripe-options.util.js";

describe("BillingStripeModule", () => {
  it("validates missing webhookSecret and apiKey in resolveBillingStripeOptions", () => {
    const emptyConfig = { get: () => undefined } as unknown as ConfigService;
    expect(() => resolveBillingStripeOptions({}, emptyConfig)).toThrow(
      /webhookSecret/,
    );
    expect(() =>
      resolveBillingStripeOptions({ webhookSecret: "whsec_1" }, emptyConfig),
    ).toThrow(/apiKey/);
  });
  it("exposes a singleton BillingDriver discoverable via DiscoveryService when imported with forRoot({})", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        DiscoveryModule,
        BillingStripeModule.forRoot({
          apiKey: "sk_test_module_123",
          webhookSecret: "whsec_module_123",
        }),
      ],
    }).compile();

    await moduleRef.init();

    const discovery = moduleRef.get(DiscoveryService);
    const discoveredDrivers = discovery
      .getProviders()
      .map((w) => w.instance as unknown)
      .filter((inst): inst is BillingDriver => inst instanceof BillingDriver);

    const driver = moduleRef.get(StripeBillingDriver);
    const client = moduleRef.get(Stripe);

    expect(discoveredDrivers).toEqual([driver]);
    expect(driver.name).toBe("stripe");
    expect(client).toBe(driver.getClient());
    await moduleRef.close();
  });

  it("supports forRootAsync and shares the singleton driver with feature modules importing bare BillingStripeModule", async () => {
    @Module({
      imports: [BillingStripeModule],
    })
    class FeatureConsumerModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        DiscoveryModule,
        BillingStripeModule.forRootAsync({
          useFactory: () => ({
            apiKey: "sk_test_async_456",
            webhookSecret: "whsec_async_456",
          }),
        }),
        FeatureConsumerModule,
      ],
    }).compile();

    await moduleRef.init();

    const discovery = moduleRef.get(DiscoveryService);
    const discoveredDrivers = discovery
      .getProviders()
      .map((w) => w.instance as unknown)
      .filter((inst): inst is BillingDriver => inst instanceof BillingDriver);

    const driver = moduleRef.get(StripeBillingDriver);
    expect(discoveredDrivers).toEqual([driver]);
    await moduleRef.close();
  });
});
