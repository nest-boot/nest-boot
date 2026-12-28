import type { WaffoPancakeBillingDriverOptions } from "../interfaces/waffo-pancake-billing-driver-options.interface.js";

/**
 * Configuration options for `BillingWaffoPancakeModule.forRoot` / `forRootAsync`.
 * Any omitted credentials fall back to `WAFFO_MERCHANT_ID`, `WAFFO_PRIVATE_KEY`,
 * `WAFFO_STORE_ID`, `WAFFO_DEFAULT_CURRENCY`, `WAFFO_ENVIRONMENT`, and `WAFFO_BASE_URL` via `ConfigService`.
 */
export type BillingWaffoPancakeModuleOptions = WaffoPancakeBillingDriverOptions;
