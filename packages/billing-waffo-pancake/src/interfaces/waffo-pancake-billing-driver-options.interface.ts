import type {
  Environment,
  VerifyWebhookOptions,
  WaffoPancake,
  WebhookPublicKeys,
} from "@waffo/pancake-ts";

import type { WaffoPancakeCustomAmountOptions } from "./waffo-pancake-custom-amount-options.interface.js";

/** Configuration options for `WaffoPancakeBillingDriver`. */
export interface WaffoPancakeBillingDriverOptions {
  /** Waffo Merchant ID (`MER_...`). Required unless an initialized `client` is provided. */
  readonly merchantId?: string;
  /** RSA private key in PEM format for server request signing. Required unless `client` is provided. */
  readonly privateKey?: string;
  /** Default Waffo Store Short ID (`STO_...`) used when issuing self-service customer portal links. */
  readonly storeId?: string;
  /** Fallback ISO 4217 currency code when omitted on a catalog mapping (defaults to `"USD"`). */
  readonly defaultCurrency?: string;
  /** Optional placeholder product configuration enabling dynamic `customAmountPayment` checkouts via `priceSnapshot`. */
  readonly customAmountPayment?: WaffoPancakeCustomAmountOptions;
  /** Waffo Pancake environment (`"test"` or `"prod"`). */
  readonly environment?: `${Environment}`;
  /** Optional API base URL override. */
  readonly baseUrl?: string;
  /** Optional custom RSA public key(s) for webhook verification. */
  readonly webhookPublicKey?: WebhookPublicKeys;
  /** Optional per-call webhook verification options (such as `toleranceMs` or `environment`). */
  readonly verifyWebhookOptions?: VerifyWebhookOptions;
  /** Optional pre-initialized `WaffoPancake` SDK client instance. */
  readonly client?: WaffoPancake;
}
