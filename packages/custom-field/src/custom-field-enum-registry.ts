import type { OnModuleDestroy } from "@nestjs/common";
import { underscore } from "inflection";

import { CustomFieldOwnerType } from "./enums/custom-field-owner-type.enum.js";
import { customFieldOwnerNameSchema } from "./schemas/custom-field-owner-name.schema.js";
import type { CustomFieldOwnerClass } from "./types/custom-field-owner-class.type.js";
import { syncCustomFieldOwnerEnumValuesMap } from "./utils/sync-custom-field-owner-enum-values-map.util.js";

let activeSignature: string | undefined;
let activeApplications = 0;

/**
 * Initializes the process-wide `CustomFieldOwnerType` GraphQL enum metadata
 * from discovered `CustomFieldModule.forFeature(...)` owners before schema generation.
 * @internal
 */
export class CustomFieldEnumRegistry implements OnModuleDestroy {
  private released = false;

  /**
   * Validates and synchronizes `CustomFieldOwnerType` for the active application.
   * @param owners - Owner entity classes registered via `CustomFieldModule.forFeature(...)`.
   * @throws {Error} When two owners normalize to the same GraphQL enum value or concurrent apps conflict.
   */
  constructor(owners: ReadonlyMap<string, CustomFieldOwnerClass>) {
    if (owners.size === 0) {
      this.released = true;
      return;
    }
    const values: Record<string, string> = {};
    for (const name of owners.keys()) {
      const enumKey = underscore(
        customFieldOwnerNameSchema.parse(name),
      ).toUpperCase();
      if (Object.hasOwn(values, enumKey)) {
        throw new Error(
          `Duplicate CustomFieldOwnerType enum value: ${enumKey}`,
        );
      }
      values[enumKey] = name;
    }

    const signature = JSON.stringify(
      Object.entries(values).sort(([a], [b]) => a.localeCompare(b)),
    );
    if (activeApplications > 0 && activeSignature !== signature) {
      throw new Error(
        "Concurrent CustomFieldModule applications must register the same owner types",
      );
    }
    if (activeApplications === 0) {
      Object.assign(CustomFieldOwnerType, values);
      syncCustomFieldOwnerEnumValuesMap(CustomFieldOwnerType);
      activeSignature = signature;
    }
    activeApplications++;
  }

  /** Releases this application's active enum registration on module shutdown. */
  onModuleDestroy(): void {
    if (this.released) {
      return;
    }
    this.released = true;
    activeApplications--;
    if (activeApplications === 0) {
      activeSignature = undefined;
      for (const key of Object.keys(CustomFieldOwnerType)) {
        Reflect.deleteProperty(CustomFieldOwnerType, key);
      }
      syncCustomFieldOwnerEnumValuesMap(CustomFieldOwnerType);
    }
  }
}
