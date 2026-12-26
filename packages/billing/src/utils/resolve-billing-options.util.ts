import {
  DEFAULT_CREDIT_CODE,
  DEFAULT_CREDIT_SCALE,
  DEFAULT_TOP_UP_EXPIRES_IN_DAYS,
} from "../billing.constants.js";
import type { BillingModuleOptions } from "../interfaces/billing-module-options.interface.js";
import type { ResolvedBillingModuleOptions } from "../interfaces/resolved-billing-module-options.interface.js";

/**
 * Validates and normalizes `BillingModuleOptions` into `ResolvedBillingModuleOptions`.
 * @param options - Raw module options supplied at root registration.
 * @returns Normalized billing configuration with validated scale and catalog keys.
 * @throws {Error} When duplicate catalog keys or out-of-range credit scale values are configured.
 */
export function resolveBillingOptions(
  options: BillingModuleOptions = {},
): ResolvedBillingModuleOptions {
  const scale = options.credit?.scale ?? DEFAULT_CREDIT_SCALE;
  if (!Number.isInteger(scale) || scale < 0 || scale > 18) {
    throw new Error(
      `Billing credit.scale must be an integer between 0 and 18; received ${String(scale)}.`,
    );
  }

  const defaultTopUpExpiresInDays =
    options.credit?.defaultTopUpExpiresInDays === undefined
      ? DEFAULT_TOP_UP_EXPIRES_IN_DAYS
      : options.credit.defaultTopUpExpiresInDays;

  if (
    defaultTopUpExpiresInDays !== null &&
    (!Number.isInteger(defaultTopUpExpiresInDays) ||
      defaultTopUpExpiresInDays <= 0)
  ) {
    throw new Error(
      "Billing credit.defaultTopUpExpiresInDays must be a positive integer or null.",
    );
  }

  const plans = [...(options.catalog?.plans ?? [])];
  const seenPlans = new Set<string>();
  for (const plan of plans) {
    if (seenPlans.has(plan.key)) {
      throw new Error(`Duplicate billing plan key "${plan.key}".`);
    }
    seenPlans.add(plan.key);
  }

  const topUpPacks = [...(options.catalog?.topUpPacks ?? [])];
  const seenPacks = new Set<string>();
  for (const pack of topUpPacks) {
    if (seenPacks.has(pack.key)) {
      throw new Error(`Duplicate billing top-up pack key "${pack.key}".`);
    }
    seenPacks.add(pack.key);
  }

  const trimmedCode = options.credit?.code?.trim();
  return {
    defaultDriver: options.defaultDriver,
    credit: {
      code:
        trimmedCode !== undefined && trimmedCode.length > 0
          ? trimmedCode
          : DEFAULT_CREDIT_CODE,
      scale,
      defaultTopUpExpiresInDays,
    },
    catalog: {
      plans,
      topUpPacks,
      customTopUp: options.catalog?.customTopUp,
    },
    queue: options.queue,
  };
}
