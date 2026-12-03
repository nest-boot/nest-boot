import type { Provider, Type } from "@nestjs/common";
import { MODULE_METADATA } from "@nestjs/common/constants.js";

import { INITIAL_CORE_METADATA } from "../database.constants.js";
import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";
import { createDriverProviders } from "./create-driver-providers.util.js";

/**
 * Registers driver-specific `MikroORM` and `EntityManager` alias providers on the
 * singleton core module so feature modules importing bare `DatabaseModule` can inject them.
 * @param coreModule - Singleton core module class (`DatabaseCoreModule`).
 * @param driver - MikroORM database driver constructor, when specified.
 * @returns Driver-specific alias providers and exported tokens.
 */
export function registerDriverProviders(
  coreModule: Type,
  driver?: DatabaseModuleOptions["driver"],
): { providers: Provider[]; exports: Type[] } {
  const driverProviders = createDriverProviders(driver);
  if (driverProviders.exports.length === 0) {
    return driverProviders;
  }

  const currentProviders = (Reflect.getMetadata(
    MODULE_METADATA.PROVIDERS,
    coreModule,
  ) ?? []) as Provider[];
  const currentExports = (Reflect.getMetadata(
    MODULE_METADATA.EXPORTS,
    coreModule,
  ) ?? []) as unknown[];

  if (!INITIAL_CORE_METADATA.has(coreModule)) {
    INITIAL_CORE_METADATA.set(coreModule, {
      providers: [...currentProviders],
      exports: [...currentExports],
    });
  }

  const existingTokens = new Set<unknown>(
    currentProviders.map((provider) =>
      typeof provider === "object" && "provide" in provider
        ? provider.provide
        : provider,
    ),
  );
  const existingExports = new Set<unknown>(currentExports);

  const nextProviders = [...currentProviders];
  const nextExports = [...currentExports];

  for (const provider of driverProviders.providers) {
    const token =
      typeof provider === "object" && "provide" in provider
        ? provider.provide
        : provider;
    if (!existingTokens.has(token)) {
      existingTokens.add(token);
      nextProviders.push(provider);
    }
  }

  for (const exported of driverProviders.exports) {
    if (!existingExports.has(exported)) {
      existingExports.add(exported);
      nextExports.push(exported);
    }
  }

  Reflect.defineMetadata(MODULE_METADATA.PROVIDERS, nextProviders, coreModule);
  Reflect.defineMetadata(MODULE_METADATA.EXPORTS, nextExports, coreModule);

  return driverProviders;
}
