import type { TaxCategory } from "@waffo/pancake-ts";

/** Options enabling dynamic custom-amount checkout via Waffo Pancake `priceSnapshot`. */
export interface WaffoPancakeCustomAmountOptions {
  /** Published placeholder one-time Waffo Product Short ID (`PROD_...`) whose session price is overridden dynamically. */
  readonly productId: string;
  /** Tax category passed in `priceSnapshot.taxCategory` (defaults to `"digital_goods"`). */
  readonly taxCategory?: TaxCategory | `${TaxCategory}`;
}
