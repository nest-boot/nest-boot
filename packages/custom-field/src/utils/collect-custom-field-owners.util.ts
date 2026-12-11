import type { DiscoveryService } from "@nestjs/core";

import { CUSTOM_FIELD_FEATURE_OWNERS } from "../custom-field.constants.js";
import type { CustomFieldOwnerClass } from "../types/custom-field-owner-class.type.js";
import { registerCustomFieldOwnerEnum } from "./register-custom-field-owner-enum.util.js";

/**
 * Collects the feature registrations visible to this Nest application.
 * @param discoveryService - Provider discovery for the application container.
 * @returns The single registration for each resource key.
 * @throws {Error} When owners are missing or have duplicate names or GraphQL enum members.
 */
export function collectCustomFieldOwners(discoveryService: DiscoveryService) {
  const entities = new Map<string, CustomFieldOwnerClass>();
  for (const provider of discoveryService.getProviders()) {
    if (provider.token !== CUSTOM_FIELD_FEATURE_OWNERS) {
      continue;
    }
    const registrations = provider.instance as CustomFieldOwnerClass[];
    for (const registration of registrations) {
      const key = registration.name;
      if (entities.has(key)) {
        throw new Error(`Duplicate custom field owner: ${key}`);
      }
      entities.set(key, registration);
    }
  }
  registerCustomFieldOwnerEnum(entities.keys());
  return entities;
}
