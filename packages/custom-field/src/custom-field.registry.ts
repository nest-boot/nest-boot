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
export const CUSTOM_FIELD_ENTITIES = Symbol("CUSTOM_FIELD_ENTITIES");
export const CUSTOM_FIELD_FEATURE_ENTITIES = Symbol(
  "CUSTOM_FIELD_FEATURE_ENTITIES",
);

/**
 * Collects the feature registrations visible to this Nest application.
 * @param discoveryService - Provider discovery for the application container.
 * @returns The single registration for each resource key.
 */
export function collectCustomFieldEntities(discoveryService: DiscoveryService) {
  const entities = new Map<string, CustomFieldRegistration>();
  const types = new Set<Type<CustomFieldOwner>>();
  for (const provider of discoveryService.getProviders()) {
    if (provider.token !== CUSTOM_FIELD_FEATURE_ENTITIES) {
      continue;
    }
    const registrations = provider.instance as Record<
      string,
      CustomFieldRegistration
    >;
    for (const [key, registration] of Object.entries(registrations)) {
      if (entities.has(key)) {
        throw new Error(`Duplicate custom field resource key: ${key}`);
      }
      if (types.has(registration.entity)) {
        throw new Error(
          `Duplicate custom field entity: ${registration.entity.name}`,
        );
      }
      entities.set(key, registration);
      types.add(registration.entity);
    }
  }
  return entities;
}
