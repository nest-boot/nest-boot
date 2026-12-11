import { vi } from "vitest";

import { CustomFieldDefinition } from "../../src/entities/custom-field-definition.entity.js";
import { CustomFieldDefinitionRepository } from "../../src/repositories/custom-field-definition.repository.js";

type SqlManager = ConstructorParameters<
  typeof CustomFieldDefinitionRepository
>[0];

/**
 * @param manager - Standalone or mocked manager supplied to the service.
 * @returns Repositories normally supplied by Nest.
 */
export function testRepositories(manager?: unknown) {
  const repository = new CustomFieldDefinitionRepository(
    manager as SqlManager,
    CustomFieldDefinition,
  );
  vi.spyOn(repository, "withManager").mockImplementation(
    (fork) =>
      new CustomFieldDefinitionRepository(
        fork as SqlManager,
        CustomFieldDefinition,
      ),
  );
  return { customFieldDefinition: repository };
}
