import type { InjectionToken, Type } from "@nestjs/common";
import { ModulesContainer } from "@nestjs/core";

import type { SavedDynamicGraphQLMetadata } from "../interfaces/saved-dynamic-graphql-metadata.interface.js";
import type { InjectableReplaceOptions } from "../types/injectable-replace-options.type.js";

export const injectableOverridesByModules = new WeakMap<
  ModulesContainer,
  Map<unknown, InjectableReplaceOptions>
>();

export const overriddenProviderTokensByModules = new WeakMap<
  ModulesContainer,
  Set<InjectionToken>
>();

export const placeholderResolvers = new WeakSet<Type>();

export const runtimeResolvers = new WeakSet<Type>();

export const dynamicCallbacksByClass = new WeakMap<Type, (() => void)[]>();

export const savedDynamicMetadataByClass = new WeakMap<
  Type,
  SavedDynamicGraphQLMetadata
>();
