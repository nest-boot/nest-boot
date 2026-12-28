import { generateKeyPairSync } from "node:crypto";

import { BillingDriver } from "@nest-boot/billing";
import type { ConfigService } from "@nest-boot/config";
import { DiscoveryModule, DiscoveryService } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { WaffoPancake } from "@waffo/pancake-ts";
import { describe, expect, it } from "vitest";

import { BillingWaffoPancakeModule } from "./billing-waffo-pancake.module.js";
import { WaffoPancakeBillingDriver } from "./drivers/waffo-pancake-billing.driver.js";
import { resolveBillingWaffoPancakeOptions } from "./utils/resolve-billing-waffo-pancake-options.util.js";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

describe("BillingWaffoPancakeModule", () => {
  it("validates missing merchant credentials in resolveBillingWaffoPancakeOptions", () => {
    const emptyConfig = { get: () => undefined } as unknown as ConfigService;
    expect(() =>
      resolveBillingWaffoPancakeOptions(undefined, emptyConfig),
    ).toThrow(/merchantId/);
  });
  it("exposes a singleton BillingDriver discoverable via DiscoveryService when imported with forRoot({})", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        DiscoveryModule,
        BillingWaffoPancakeModule.forRoot({
          merchantId: "MER_5xK9mRtYvWnPqLsJ3hBfDe",
          privateKey,
          storeId: "STO_5xK9mRtYvWnPqLsJ3hBfDe",
        }),
      ],
    }).compile();

    await moduleRef.init();

    const discovery = moduleRef.get(DiscoveryService);
    const discoveredDrivers = discovery
      .getProviders()
      .map((w) => w.instance as unknown)
      .filter((inst): inst is BillingDriver => inst instanceof BillingDriver);

    const driver = moduleRef.get(WaffoPancakeBillingDriver);
    const client = moduleRef.get(WaffoPancake);

    expect(discoveredDrivers).toEqual([driver]);
    expect(driver.name).toBe("waffo-pancake");
    expect(client).toBe(driver.getClient());
    await moduleRef.close();
  });

  it("supports forRootAsync and normalizes escaped PEM newlines", async () => {
    const escapedPem = privateKey.replaceAll("\n", "\\n");

    const moduleRef = await Test.createTestingModule({
      imports: [
        DiscoveryModule,
        BillingWaffoPancakeModule.forRootAsync({
          useFactory: () => ({
            merchantId: "MER_7aB2cDeFgHiJkLmN8pQrSt",
            privateKey: escapedPem,
            storeId: "STO_7aB2cDeFgHiJkLmN8pQrSt",
            environment: "test",
          }),
        }),
      ],
    }).compile();

    await moduleRef.init();

    const discovery = moduleRef.get(DiscoveryService);
    const discoveredDrivers = discovery
      .getProviders()
      .map((w) => w.instance as unknown)
      .filter((inst): inst is BillingDriver => inst instanceof BillingDriver);

    const driver = moduleRef.get(WaffoPancakeBillingDriver);
    expect(discoveredDrivers).toEqual([driver]);
    await moduleRef.close();
  });
});
