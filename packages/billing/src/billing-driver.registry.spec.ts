import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Scope,
} from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { describe, expect, it } from "vitest";

import { MODULE_OPTIONS_TOKEN } from "./billing.constants.js";
import { BillingDriverRegistry } from "./billing-driver.registry.js";
import { BillingDriver } from "./drivers/billing.driver.js";
import { BillingUnsupportedOperationError } from "./errors/billing-unsupported-operation.error.js";

@Injectable()
class StripeStubDriver extends BillingDriver {
  readonly name = "stripe";
  readonly capabilities = {
    subscription: true,
    oneTimePayment: true,
    customAmountPayment: false,
    customerPortal: false,
    planChangeSession: false,
    apiCancelSubscription: false,
    apiResumeSubscription: false,
    fetchSubscription: false,
  };

  async createCheckoutSession() {
    return await Promise.resolve({
      externalSessionId: "cs_1",
      checkoutUrl: "https://example.com/checkout",
    });
  }

  async parseWebhook() {
    return await Promise.resolve([]);
  }
}

@Injectable()
class WaffoStubDriver extends BillingDriver {
  readonly name = "waffo-pancake";
  readonly capabilities = {
    subscription: true,
    oneTimePayment: true,
    customAmountPayment: false,
    customerPortal: false,
    planChangeSession: false,
    apiCancelSubscription: false,
    apiResumeSubscription: false,
    fetchSubscription: false,
  };

  async createCheckoutSession() {
    return await Promise.resolve({
      externalSessionId: "cs_2",
      checkoutUrl: "https://example.com/waffo",
    });
  }

  async parseWebhook() {
    return await Promise.resolve([]);
  }
}

describe("BillingDriverRegistry & BillingDriver defaults", () => {
  it("automatically discovers BillingDriver providers via DiscoveryService on module init", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [DiscoveryModule],
      providers: [
        {
          provide: MODULE_OPTIONS_TOKEN,
          useValue: { defaultDriver: "waffo-pancake" },
        },
        BillingDriverRegistry,
        StripeStubDriver,
        WaffoStubDriver,
      ],
    }).compile();

    await moduleRef.init();

    const registry = moduleRef.get(BillingDriverRegistry);
    const stripe = moduleRef.get(StripeStubDriver);
    const waffo = moduleRef.get(WaffoStubDriver);

    expect(registry.listNames()).toEqual(["stripe", "waffo-pancake"]);
    expect(registry.has("stripe")).toBe(true);
    expect(registry.getOrThrow()).toBe(waffo);
    expect(registry.getOrThrow("stripe")).toBe(stripe);
    expect(() => registry.getOrThrow("unknown")).toThrow(NotFoundException);

    await moduleRef.close();
  });

  it("rejects duplicate driver names and missing drivers via DiscoveryService", async () => {
    @Injectable()
    class DuplicateStripeDriver extends StripeStubDriver {}

    const duplicateModule = await Test.createTestingModule({
      imports: [DiscoveryModule],
      providers: [
        BillingDriverRegistry,
        StripeStubDriver,
        DuplicateStripeDriver,
      ],
    }).compile();

    await expect(duplicateModule.init()).rejects.toThrow(/Duplicate/);

    const emptyModule = await Test.createTestingModule({
      imports: [DiscoveryModule],
      providers: [BillingDriverRegistry],
    }).compile();
    await emptyModule.init();

    expect(() => emptyModule.get(BillingDriverRegistry).getOrThrow()).toThrow(
      BadRequestException,
    );
    await emptyModule.close();
  });

  it("fails fast at startup if any BillingDriver uses REQUEST, TRANSIENT, or non-static dependency scope", async () => {
    @Injectable({ scope: Scope.REQUEST })
    class RequestScopedDriver extends StripeStubDriver {}

    const requestScopedModule = await Test.createTestingModule({
      imports: [DiscoveryModule],
      providers: [BillingDriverRegistry, RequestScopedDriver],
    }).compile();

    await expect(requestScopedModule.init()).rejects.toThrow(
      /RequestScopedDriver.*singleton/,
    );

    @Injectable({ scope: Scope.TRANSIENT })
    class TransientScopedDriver extends StripeStubDriver {}

    const transientScopedModule = await Test.createTestingModule({
      imports: [DiscoveryModule],
      providers: [BillingDriverRegistry, TransientScopedDriver],
    }).compile();

    await expect(transientScopedModule.init()).rejects.toThrow(
      /TransientScopedDriver.*singleton/,
    );

    @Injectable({ scope: Scope.REQUEST })
    class RequestScopedDependency {}

    @Injectable()
    class TaintedSingletonDriver extends StripeStubDriver {
      constructor(readonly requestScopedDependency: RequestScopedDependency) {
        super();
      }
    }

    const taintedModule = await Test.createTestingModule({
      imports: [DiscoveryModule],
      providers: [
        BillingDriverRegistry,
        RequestScopedDependency,
        TaintedSingletonDriver,
      ],
    }).compile();

    await expect(taintedModule.init()).rejects.toThrow(
      /TaintedSingletonDriver.*singleton/,
    );
  });

  it("throws BillingUnsupportedOperationError on unimplemented optional methods", async () => {
    const stub = new StripeStubDriver();
    await expect(
      stub.createPortalSession({ workspaceId: "ws_1" }),
    ).rejects.toBeInstanceOf(BillingUnsupportedOperationError);
    await expect(
      stub.cancelSubscription({ externalSubscriptionId: "sub_1" }),
    ).rejects.toBeInstanceOf(BillingUnsupportedOperationError);
    await expect(
      stub.resumeSubscription({
        workspaceId: "ws_1",
        externalSubscriptionId: "sub_1",
      }),
    ).rejects.toBeInstanceOf(BillingUnsupportedOperationError);
    await expect(stub.fetchSubscription("sub_1")).resolves.toBeNull();
  });
});
