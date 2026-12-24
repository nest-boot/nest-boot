import type { BillingCustomTopUpOptions } from "./billing-custom-top-up-options.interface.js";
import type { BillingPlanDefinition } from "./billing-plan-definition.interface.js";
import type { BillingTopUpPackDefinition } from "./billing-top-up-pack-definition.interface.js";

/** Application catalog of subscription plans and prepaid top-up packs. */
export interface BillingCatalogOptions {
  /** Recurring subscription plans. */
  readonly plans?: readonly BillingPlanDefinition[];
  /** One-time prepaid Credits top-up packs. */
  readonly topUpPacks?: readonly BillingTopUpPackDefinition[];
  /** Optional server-side rate and bounds enabling dynamic custom-amount Credits top-up checkouts. */
  readonly customTopUp?: BillingCustomTopUpOptions;
}
