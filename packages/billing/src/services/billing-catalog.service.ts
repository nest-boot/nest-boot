import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import {
  BILLING_GRANT_PRIORITY,
  MODULE_OPTIONS_TOKEN,
} from "../billing.constants.js";
import type { BillingCustomTopUpOptions } from "../interfaces/billing-custom-top-up-options.interface.js";
import type { BillingPlanDefinition } from "../interfaces/billing-plan-definition.interface.js";
import type { BillingProviderProductMapping } from "../interfaces/billing-provider-product-mapping.interface.js";
import type { BillingTopUpPackDefinition } from "../interfaces/billing-top-up-pack-definition.interface.js";
import type { ResolvedBillingModuleOptions } from "../interfaces/resolved-billing-module-options.interface.js";
import { formatAtomicCredits } from "../utils/format-atomic-credits.util.js";
import { toAtomicCredits } from "../utils/to-atomic-credits.util.js";

/**
 * Resolves declarative subscription plans, prepaid top-up packs, provider product mappings,
 * and Credit unit conversions configured on `BillingModule`.
 */
@Injectable()
export class BillingCatalogService {
  private readonly plansByKey = new Map<string, BillingPlanDefinition>();
  private readonly packsByKey = new Map<string, BillingTopUpPackDefinition>();

  /**
   * Creates a BillingCatalogService instance.
   * @param options - Resolved billing module options.
   */
  constructor(
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: ResolvedBillingModuleOptions,
  ) {
    for (const plan of options.catalog.plans) {
      this.plansByKey.set(plan.key, plan);
    }
    for (const pack of options.catalog.topUpPacks) {
      this.packsByKey.set(pack.key, pack);
    }
  }

  /**
   * Configured Credit unit code (defaults to `"credits"`).
   * @returns Credit unit code string.
   */
  get creditCode(): string {
    return this.options.credit.code;
  }

  /**
   * Configured decimal precision scale for atomic Credit units (defaults to `6`).
   * @returns Integer decimal precision scale.
   */
  get creditScale(): number {
    return this.options.credit.scale;
  }

  /**
   * Default validity window in days for top-up Credits (`365` by default, or `null` if non-expiring).
   * @returns Positive integer days or `null`.
   */
  get defaultTopUpExpiresInDays(): number | null {
    return this.options.credit.defaultTopUpExpiresInDays;
  }

  /**
   * Converts a display Credit amount (or raw `bigint`) into atomic storage units.
   * @param amount - Display credit number/string or already-atomic `bigint`.
   * @returns Atomic `bigint` credit units.
   */
  toAtomic(amount: number | string | bigint): bigint {
    return toAtomicCredits(amount, this.creditScale);
  }

  /**
   * Formats atomic Credit storage units into a trimmed human-readable decimal string.
   * @param atomicAmount - Atomic credit units.
   * @returns Formatted decimal string.
   */
  formatAtomic(atomicAmount: bigint): string {
    return formatAtomicCredits(atomicAmount, this.creditScale);
  }

  /**
   * Lists all configured subscription plans.
   * @returns Configured plan definitions.
   */
  listPlans(): readonly BillingPlanDefinition[] {
    return this.options.catalog.plans;
  }

  /**
   * Lists all configured prepaid top-up packs.
   * @returns Configured top-up pack definitions.
   */
  listTopUpPacks(): readonly BillingTopUpPackDefinition[] {
    return this.options.catalog.topUpPacks;
  }

  /**
   * Looks up a subscription plan by key.
   * @param key - Plan catalog key.
   * @returns Matching plan definition, or `undefined`.
   */
  findPlan(key: string): BillingPlanDefinition | undefined {
    return this.plansByKey.get(key);
  }

  /**
   * Looks up a subscription plan by key or throws `NotFoundException`.
   * @param key - Plan catalog key.
   * @returns Matching plan definition.
   * @throws {NotFoundException} When the plan key does not exist in the catalog.
   */
  getPlanOrThrow(key: string): BillingPlanDefinition {
    const plan = this.plansByKey.get(key);
    if (!plan) {
      throw new NotFoundException(
        `Unknown billing subscription plan "${key}".`,
      );
    }
    return plan;
  }

  /**
   * Looks up a prepaid top-up pack by key.
   * @param key - Top-up pack catalog key.
   * @returns Matching top-up pack definition, or `undefined`.
   */
  findTopUpPack(key: string): BillingTopUpPackDefinition | undefined {
    return this.packsByKey.get(key);
  }

  /**
   * Looks up a prepaid top-up pack by key or throws `NotFoundException`.
   * @param key - Top-up pack catalog key.
   * @returns Matching top-up pack definition.
   * @throws {NotFoundException} When the top-up pack key does not exist in the catalog.
   */
  getTopUpPackOrThrow(key: string): BillingTopUpPackDefinition {
    const pack = this.packsByKey.get(key);
    if (!pack) {
      throw new NotFoundException(`Unknown billing top-up pack "${key}".`);
    }
    return pack;
  }

  /**
   * Resolves the provider mapping for a subscription plan on a specific driver.
   * @param planKey - Plan catalog key.
   * @param driverName - Billing driver identifier.
   * @returns Plan definition and its provider mapping.
   * @throws {BadRequestException} When the plan has no mapping for `driverName`.
   */
  resolvePlanProviderOrThrow(
    planKey: string,
    driverName: string,
  ): {
    plan: BillingPlanDefinition;
    mapping: BillingProviderProductMapping;
  } {
    const plan = this.getPlanOrThrow(planKey);
    const mapping = plan.providers[driverName];
    if (!mapping) {
      throw new BadRequestException(
        `Billing plan "${planKey}" has no provider mapping for driver "${driverName}".`,
      );
    }
    return { plan, mapping };
  }

  /**
   * Resolves the provider mapping for a top-up pack on a specific driver.
   * @param packKey - Top-up pack catalog key.
   * @param driverName - Billing driver identifier.
   * @returns Top-up pack definition and its provider mapping.
   * @throws {BadRequestException} When the pack has no mapping for `driverName`.
   */
  resolveTopUpPackProviderOrThrow(
    packKey: string,
    driverName: string,
  ): {
    pack: BillingTopUpPackDefinition;
    mapping: BillingProviderProductMapping;
  } {
    const pack = this.getTopUpPackOrThrow(packKey);
    const mapping = pack.providers[driverName];
    if (!mapping) {
      throw new BadRequestException(
        `Billing top-up pack "${packKey}" has no provider mapping for driver "${driverName}".`,
      );
    }
    return { pack, mapping };
  }

  /**
   * Reverse-resolves a subscription plan from a driver name and remote price/product ID.
   * @param driverName - Billing driver identifier.
   * @param externalProductId - Remote price or product identifier.
   * @returns Matching plan definition, or `undefined`.
   */
  findPlanByExternalProduct(
    driverName: string,
    externalProductId: string,
  ): BillingPlanDefinition | undefined {
    return this.options.catalog.plans.find(
      (plan) => plan.providers[driverName]?.productId === externalProductId,
    );
  }

  /**
   * Configured server-side dynamic custom-amount top-up pricing rules, if enabled.
   * @returns Custom top-up options or `undefined`.
   */
  get customTopUp(): BillingCustomTopUpOptions | undefined {
    return this.options.catalog.customTopUp;
  }

  /**
   * Validates and prices a dynamic custom-amount Credits top-up request against `catalog.customTopUp`.
   * @param credits - Whole display Credits requested by the caller.
   * @returns Resolved minor-unit charge amount, currency, atomic Credits, expiration, priority, and title.
   * @throws {BadRequestException} When `catalog.customTopUp` is disabled or `credits` violates configured bounds/step.
   */
  quoteCustomTopUpOrThrow(credits: number): {
    currency: string;
    amount: bigint;
    atomicCredits: bigint;
    expiresInDays: number | null;
    priority: number;
    productName: string;
  } {
    const policy = this.options.catalog.customTopUp;
    if (!policy) {
      throw new BadRequestException(
        "Dynamic custom-amount Credits top-ups are not enabled in the billing catalog.",
      );
    }
    if (!Number.isInteger(credits) || credits <= 0) {
      throw new BadRequestException(
        "Custom top-up Credits must be a positive integer.",
      );
    }

    const step = policy.creditsPerUnit ?? 1;
    const min = policy.minCredits ?? step;
    const max = policy.maxCredits ?? 1_000_000;
    if (credits < min || credits > max) {
      throw new BadRequestException(
        `Custom top-up Credits must be between ${String(min)} and ${String(max)}.`,
      );
    }
    if (credits % step !== 0) {
      throw new BadRequestException(
        `Custom top-up Credits must be a multiple of ${String(step)}.`,
      );
    }

    const unitAmount =
      typeof policy.unitAmount === "bigint"
        ? policy.unitAmount
        : BigInt(policy.unitAmount);
    const units = BigInt(credits / step);
    const amount = units * unitAmount;
    if (amount <= 0n) {
      throw new BadRequestException(
        "Calculated custom top-up charge amount must be positive.",
      );
    }

    const expiresInDays =
      policy.expiresInDays === undefined
        ? this.defaultTopUpExpiresInDays
        : policy.expiresInDays;

    return {
      currency: policy.currency.trim().toUpperCase(),
      amount,
      atomicCredits: this.toAtomic(credits),
      expiresInDays,
      priority: policy.priority ?? BILLING_GRANT_PRIORITY.TOP_UP,
      productName: `${String(credits)} ${policy.name ?? "Credits Top-Up"}`,
    };
  }
}
