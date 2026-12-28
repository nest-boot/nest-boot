import type { BaseQueue } from "@nest-boot/queue";

import type { BillingCustomTopUpOptions } from "./billing-custom-top-up-options.interface.js";
import type { BillingPlanDefinition } from "./billing-plan-definition.interface.js";
import type { BillingTopUpPackDefinition } from "./billing-top-up-pack-definition.interface.js";

/** Validated and defaulted runtime configuration used internally by `@nest-boot/billing`. */
export interface ResolvedBillingModuleOptions {
  readonly defaultDriver?: string;
  readonly credit: {
    readonly code: string;
    readonly scale: number;
    readonly defaultTopUpExpiresInDays: number | null;
  };
  readonly catalog: {
    readonly plans: readonly BillingPlanDefinition[];
    readonly topUpPacks: readonly BillingTopUpPackDefinition[];
    readonly customTopUp?: BillingCustomTopUpOptions;
  };
  readonly queue?: ConstructorParameters<typeof BaseQueue>[0];
}
