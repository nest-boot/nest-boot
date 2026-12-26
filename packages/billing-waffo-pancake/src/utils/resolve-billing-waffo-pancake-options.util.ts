import type { ConfigService } from "@nest-boot/config";

import type { WaffoPancakeBillingDriverOptions } from "../interfaces/waffo-pancake-billing-driver-options.interface.js";

/**
 * Merges explicit `WaffoPancakeBillingDriverOptions` with `WAFFO_*` settings from `ConfigService`.
 * Automatically normalizes escaped `\n` sequences in PEM private keys loaded from `.env` files.
 * @param options - Explicit options passed to `BillingWaffoPancakeModule.forRoot` / `forRootAsync`.
 * @param configService - Nest Boot configuration service.
 * @returns Validated `WaffoPancakeBillingDriverOptions`.
 * @throws {Error} When neither `client` nor (`merchantId` + `privateKey`) can be resolved.
 */
export function resolveBillingWaffoPancakeOptions(
  options: WaffoPancakeBillingDriverOptions = {},
  configService: ConfigService,
): WaffoPancakeBillingDriverOptions {
  const merchantId =
    options.merchantId ?? configService.get("WAFFO_MERCHANT_ID");
  const rawPrivateKey =
    options.privateKey ?? configService.get("WAFFO_PRIVATE_KEY");
  const privateKey = rawPrivateKey?.replaceAll("\\n", "\n");
  const storeId = options.storeId ?? configService.get("WAFFO_STORE_ID");
  const defaultCurrency =
    options.defaultCurrency ?? configService.get("WAFFO_DEFAULT_CURRENCY");
  const baseUrl = options.baseUrl ?? configService.get("WAFFO_BASE_URL");

  const rawEnv = options.environment ?? configService.get("WAFFO_ENVIRONMENT");
  const environment =
    rawEnv === "test" || rawEnv === "prod" ? rawEnv : undefined;
  const envCustomProductId = configService.get(
    "WAFFO_CUSTOM_AMOUNT_PRODUCT_ID",
  );
  const customAmountPayment =
    options.customAmountPayment ??
    (envCustomProductId?.trim()
      ? { productId: envCustomProductId.trim() }
      : undefined);

  if (!options.client && (!merchantId?.trim() || !privateKey?.trim())) {
    throw new Error(
      "BillingWaffoPancakeModule requires `client` or both `merchantId` (`WAFFO_MERCHANT_ID`) and `privateKey` (`WAFFO_PRIVATE_KEY`).",
    );
  }

  return {
    ...options,
    merchantId,
    privateKey,
    storeId,
    defaultCurrency,
    customAmountPayment,
    environment,
    baseUrl,
  };
}
