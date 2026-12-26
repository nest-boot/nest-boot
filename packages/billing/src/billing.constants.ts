/** Injection token for the raw options passed to `BillingModule.forRoot` / `forRootAsync`. */
export const BASE_MODULE_OPTIONS_TOKEN = Symbol(
  "BILLING_BASE_MODULE_OPTIONS_TOKEN",
);

/** Injection token for the normalized `ResolvedBillingModuleOptions`. */
export const MODULE_OPTIONS_TOKEN = Symbol("BILLING_MODULE_OPTIONS_TOKEN");

/** Injection token for the mounted webhook controller route path. */
export const BILLING_WEBHOOK_PATH = Symbol("BILLING_WEBHOOK_PATH");

/** Injection token for the maximum raw webhook payload byte size accepted by `BillingWebhookController`. */
export const BILLING_WEBHOOK_MAX_BODY_BYTES = Symbol(
  "BILLING_WEBHOOK_MAX_BODY_BYTES",
);

/** Default HTTP route prefix for incoming payment provider webhooks. */
export const DEFAULT_BILLING_WEBHOOK_PATH = "billing/webhooks";

/** Default maximum webhook request body size in bytes (`1 MiB`). */
export const DEFAULT_MAX_BILLING_WEBHOOK_BODY_BYTES = 1_048_576;

/** Default decimal scale for atomic Credit storage (`1 Credit = 1_000_000` atomic units). */
export const DEFAULT_CREDIT_SCALE = 6;

/** Default Credit currency code exposed by the wallet ledger. */
export const DEFAULT_CREDIT_CODE = "credits";

/** Default top-up credit grant validity duration in days (1 year). */
export const DEFAULT_TOP_UP_EXPIRES_IN_DAYS = 365;

/** Default deduction priorities (lower number is consumed first). */
export const BILLING_GRANT_PRIORITY = {
  SUBSCRIPTION: 10,
  BONUS: 20,
  MANUAL: 25,
  TOP_UP: 30,
} as const;
