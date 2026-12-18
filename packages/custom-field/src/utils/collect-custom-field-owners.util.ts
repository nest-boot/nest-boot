import type { DynamicEnumRegistry } from "@nest-boot/graphql";
import type { DiscoveryService } from "@nestjs/core";
import type { GraphQLEnumValueConfigMap } from "graphql";
import { underscore } from "inflection";

import { CUSTOM_FIELD_FEATURE_OWNERS } from "../custom-field.constants.js";
import { CustomFieldOwnerType } from "../enums/custom-field-owner-type.enum.js";
import { customFieldOwnerNameSchema } from "../schemas/custom-field-owner-name.schema.js";
import type { CustomFieldOwnerClass } from "../types/custom-field-owner-class.type.js";

/**
 * Collects the feature registrations visible to this Nest application.
 * @param discoveryService - Provider discovery for the application container.
 * @param enums - Application enum registry.
 * @returns The single registration for each resource key.
 * @throws {Error} When owners are missing or have duplicate names or GraphQL enum members.
 */
export function collectCustomFieldOwners(
  discoveryService: DiscoveryService,
  enums: DynamicEnumRegistry,
) {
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
  if (!entities.size) {
    throw new Error(
      "Register at least one custom field owner with CustomFieldModule.forFeature([Owner]).",
    );
  }
  const values: GraphQLEnumValueConfigMap = {};
  for (const owner of entities.keys()) {
    const name = underscore(
      customFieldOwnerNameSchema.parse(owner),
    ).toUpperCase();
    if (Object.hasOwn(values, name)) {
      throw new Error(`Duplicate CustomFieldOwnerType enum value: ${name}`);
    }
    values[name] = {
      value: owner,
      description: `Custom fields attached to \`${owner}\` resources.`,
    };
  }
  enums.register(CustomFieldOwnerType, values);
  return entities;
}
