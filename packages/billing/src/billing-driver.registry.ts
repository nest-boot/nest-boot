import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  type OnModuleInit,
  Optional,
  Scope,
} from "@nestjs/common";
import { DiscoveryService } from "@nestjs/core";

import { MODULE_OPTIONS_TOKEN } from "./billing.constants.js";
import { BillingDriver } from "./drivers/billing.driver.js";
import type { ResolvedBillingModuleOptions } from "./interfaces/resolved-billing-module-options.interface.js";

/**
 * Internal DI registry that automatically discovers all singleton `BillingDriver` providers
 * across loaded Nest modules via `DiscoveryService` during `onModuleInit`.
 */
@Injectable()
export class BillingDriverRegistry implements OnModuleInit {
  private readonly drivers = new Map<string, BillingDriver>();
  private readonly explicitDefaultDriver?: string;

  /**
   * Creates a BillingDriverRegistry instance.
   * @param discoveryService - NestJS discovery service scanning loaded module providers.
   * @param options - Optional resolved billing module configuration supplying `defaultDriver`.
   */
  constructor(
    private readonly discoveryService: DiscoveryService,
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    options?: ResolvedBillingModuleOptions,
  ) {
    this.explicitDefaultDriver = options?.defaultDriver;
  }

  /**
   * Scans all Nest providers and indexes every singleton `BillingDriver` instance by its `name`.
   * @throws {Error} When a `BillingDriver` provider uses a non-singleton scope, has an empty name, or collides on `name`.
   */
  onModuleInit(): void {
    this.drivers.clear();
    for (const wrapper of this.discoveryService.getProviders()) {
      const instance: unknown = wrapper.instance;
      const metatype: unknown = wrapper.metatype;
      const token: unknown = wrapper.token;
      const isDriverProvider =
        instance instanceof BillingDriver ||
        this.isBillingDriverType(metatype) ||
        this.isBillingDriverType(token);

      if (!isDriverProvider) {
        continue;
      }

      const isNonSingletonScope =
        wrapper.isTransient ||
        (wrapper.scope !== undefined && wrapper.scope !== Scope.DEFAULT) ||
        (typeof wrapper.isDependencyTreeStatic === "function" &&
          !wrapper.isDependencyTreeStatic());

      if (isNonSingletonScope) {
        const providerName =
          typeof wrapper.name === "string" && wrapper.name.length > 0
            ? wrapper.name
            : typeof metatype === "function" && metatype.name.length > 0
              ? metatype.name
              : "BillingDriver";
        throw new Error(
          `BillingDriver "${providerName}" must use singleton (Scope.DEFAULT) scope; request-scoped or transient billing drivers cannot be discovered at startup.`,
        );
      }

      if (instance instanceof BillingDriver) {
        this.indexDriver(instance);
      }
    }
  }

  /**
   * Lists all discovered driver names in discovery order.
   * @returns Discovered driver identifiers.
   */
  listNames(): string[] {
    return [...this.drivers.keys()];
  }

  /**
   * Checks whether a driver with the given name was discovered.
   * @param name - Driver identifier.
   * @returns `true` if discovered.
   */
  has(name: string): boolean {
    return this.drivers.has(name);
  }

  /**
   * Resolves a driver by explicit name or falls back to the configured `defaultDriver`
   * (or the first discovered driver when `defaultDriver` was omitted).
   * @param name - Optional explicit driver identifier.
   * @returns Matching `BillingDriver` instance.
   * @throws {BadRequestException} When no driver module is registered or specified.
   * @throws {NotFoundException} When the requested (or default) driver name was not discovered.
   */
  getOrThrow(name?: string): BillingDriver {
    const firstDiscovered = this.drivers.keys().next().value;
    const target = name ?? this.explicitDefaultDriver ?? firstDiscovered;
    if (!target) {
      throw new BadRequestException(
        "No billing driver provider was discovered or specified.",
      );
    }
    const driver = this.drivers.get(target);
    if (!driver) {
      throw new NotFoundException(`Unknown billing driver "${target}".`);
    }
    return driver;
  }

  private isBillingDriverType(target: unknown): boolean {
    return (
      typeof target === "function" &&
      (target === BillingDriver || target.prototype instanceof BillingDriver)
    );
  }

  private indexDriver(driver: BillingDriver): void {
    const normalized = driver.name.trim();
    if (!normalized) {
      throw new Error("BillingDriver.name must be a non-empty string.");
    }
    const existing = this.drivers.get(normalized);
    if (existing && existing !== driver) {
      throw new Error(`Duplicate billing driver discovered: "${normalized}".`);
    }
    this.drivers.set(normalized, driver);
  }
}
