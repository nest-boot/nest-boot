import type { EntityClass } from "@mikro-orm/core";

import type { FileMappingOptions } from "../interfaces/file-mapping-options.interface.js";
import type { FileReferenceOwner } from "../types/file-reference-owner.type.js";
import { createManagedFileMapping } from "./create-managed-file-mapping.util.js";

/**
 * Creates independent ORM schemas for this registration, with owner cleanup triggers and file foreign keys.
 * @param owners - Entity classes registered by feature modules.
 * @param options - Enabled file ownership scopes.
 * @returns ORM entities and their post-discovery mapping for runtime and migration generation.
 */
export function createFileMapping(
  owners: readonly EntityClass<FileReferenceOwner>[] = [],
  options: FileMappingOptions = {},
) {
  const mapping = createManagedFileMapping(owners, options);
  return { ...mapping, entities: [...mapping.entities, ...new Set(owners)] };
}
