import type { Ref } from "@mikro-orm/core";
import type { AuthContext, Workspace } from "@nest-boot/auth";
import type { Type } from "@nestjs/common";
import type { DiscoveryService } from "@nestjs/core";

import type { WithCustomFields } from "./utils/mixin-custom-fields.util.js";

export interface CustomFieldOwner extends WithCustomFields {
  id: string;
  workspace: Ref<Workspace>;
}
export interface CustomFieldRegistration<
  T extends CustomFieldOwner = CustomFieldOwner,
> {
  entity: Type<T>;
  beforeUpdate?(owner: T, authContext: AuthContext): void;
}
export type CustomFieldFeatureOwner =
  | Type<CustomFieldOwner>
  | CustomFieldRegistration;

export const CUSTOM_FIELD_OWNERS = Symbol("CUSTOM_FIELD_OWNERS");
export const CUSTOM_FIELD_FEATURE_OWNERS = Symbol(
  "CUSTOM_FIELD_FEATURE_OWNERS",
);

/**
 * Collects the feature registrations visible to this Nest application.
 * @param discoveryService - Provider discovery for the application container.
 * @returns The single registration for each resource key.
 */
export function collectCustomFieldOwners(discoveryService: DiscoveryService) {
  const entities = new Map<string, CustomFieldRegistration>();
  for (const provider of discoveryService.getProviders()) {
    if (provider.token !== CUSTOM_FIELD_FEATURE_OWNERS) {
      continue;
    }
    const registrations = provider.instance as CustomFieldRegistration[];
    for (const registration of registrations) {
      const key = registration.entity.name;
      if (entities.has(key)) {
        throw new Error(`Duplicate custom field owner: ${key}`);
      }
      entities.set(key, registration);
    }
  }
  return entities;
}
