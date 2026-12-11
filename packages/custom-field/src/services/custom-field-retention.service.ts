import { EntityManager, LockMode } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { Inject, Injectable } from "@nestjs/common";

import { CUSTOM_FIELD_OWNERS } from "../custom-field.constants.js";
import { CustomFieldDefinitionRepository } from "../repositories/custom-field-definition.repository.js";
import type { CustomFieldOwnerClass } from "../types/custom-field-owner-class.type.js";

@Injectable()
export class CustomFieldRetentionService {
  constructor(
    private readonly customFieldDefinitionRepository: CustomFieldDefinitionRepository,
    @Inject(EntityManager) private readonly em: SqlEntityManager,
    @Inject(CUSTOM_FIELD_OWNERS)
    private readonly owners: ReadonlyMap<string, CustomFieldOwnerClass>,
  ) {}

  /** Drain up to 100 short transactions per run so unrelated edits can proceed between batches. */
  async purgeDeletedFieldValues(): Promise<void> {
    const ownerTypes = [...this.owners.keys()];
    if (!ownerTypes.length) {
      return;
    }
    for (let batch = 0; batch < 100; batch++) {
      if (!(await this.purgeDeletionBatch(ownerTypes))) {
        return;
      }
    }
  }

  private async purgeDeletionBatch(ownerTypes: string[]): Promise<boolean> {
    return await this.em.transactional(async (em) => {
      const [definition] = await this.customFieldDefinitionRepository
        .withManager(em)
        .find(
          { ownerType: { $in: ownerTypes }, deletedAt: { $ne: null } },
          {
            filters: { activeDefinition: false },
            fields: ["id", "workspace", "ownerType"],
            orderBy: { id: "asc" },
            lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE,
            limit: 1,
          },
        );
      if (!definition) {
        return false;
      }
      const registered = this.owners.get(definition.ownerType);
      if (!registered) {
        throw new Error(
          `Unregistered custom field owner: ${definition.ownerType}`,
        );
      }
      const limit = 100;
      const affectedRows =
        await this.customFieldDefinitionRepository.purgeOwnerValues(
          em,
          registered,
          definition.workspace.id,
          definition.id,
          limit,
        );
      if (affectedRows < limit) {
        em.remove(definition);
      }
      return true;
    });
  }
}
