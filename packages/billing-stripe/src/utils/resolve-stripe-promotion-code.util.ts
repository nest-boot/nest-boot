import { BadRequestException } from "@nestjs/common";
import type Stripe from "stripe";

/**
 * Resolves a human-readable promotion code string (such as `"LAUNCH50"`) into an active Stripe
 * `PromotionCode` identifier (`promo_...`) via `stripe.promotionCodes.list`.
 * @param stripe - Configured Stripe SDK client.
 * @param promotionCode - Customer-facing promotion code string.
 * @returns Active Stripe `promo_...` identifier.
 * @throws {BadRequestException} When the code is blank, unknown, or inactive.
 */
export async function resolveStripePromotionCode(
  stripe: Stripe,
  promotionCode: string,
): Promise<string> {
  const trimmed = promotionCode.trim();
  if (!trimmed) {
    throw new BadRequestException("Promotion code cannot be empty.");
  }

  const response = await stripe.promotionCodes.list({
    code: trimmed,
    active: true,
    limit: 1,
  });
  const matched = response.data?.[0];
  if (!matched) {
    throw new BadRequestException(
      `Promotion code "${trimmed}" is invalid or inactive.`,
    );
  }
  return matched.id;
}
