import { EntityManager, LockMode, raw } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { Inject, Injectable, Optional } from "@nestjs/common";

import { CUSTOM_FIELD_OWNERS } from "../custom-field.constants.js";
import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import type { CustomFieldOwnerClass } from "../types/custom-field-owner-class.type.js";

@Injectable()
export class CustomFieldRetentionService {
  constructor(
    @Inject(EntityManager) private readonly em: SqlEntityManager,
    @Optional()
    @Inject(CUSTOM_FIELD_OWNERS)
    private readonly owners: ReadonlyMap<
      string,
      CustomFieldOwnerClass
    > = new Map(),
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
      const [definition] = await em.find(
        CustomFieldDefinition,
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
      // QueryBuilder includes soft-deleted rows hidden by default ORM filters.
      const batch = em
        .createQueryBuilder(registered)
        .select("id")
        .where({
          workspace: definition.workspace.id,
          customFields: { $hasKey: definition.id },
        })
        .orderBy({ id: "asc" })
        .limit(limit)
        .setLockMode(LockMode.PESSIMISTIC_WRITE);
      const [column] =
        em.getMetadata(registered).properties.customFields.fieldNames;
      const { affectedRows } = await em
        .createQueryBuilder(registered)
        .with("cleanup_batch", batch, { columns: ["owner_id"] })
        .update({ customFields: raw("?? - ?::text", [column, definition.id]) })
        .where({
          workspace: definition.workspace.id,
          id: { $in: raw("select owner_id from cleanup_batch") },
        })
        // An explicit RETURNING prevents MikroORM from returning the raw-updated JSON.
        .returning("id")
        .execute("run");
      if (affectedRows < limit) {
        em.remove(definition);
      }
      return true;
    });
  }
}
