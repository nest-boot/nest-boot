import { LockMode, raw } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { EntityRepository, Repository } from "@nest-boot/database";

import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import type { CustomFieldOwnerClass } from "../types/custom-field-owner-class.type.js";

@Repository(CustomFieldDefinition)
export class CustomFieldDefinitionRepository extends EntityRepository<CustomFieldDefinition> {
  async purgeOwnerValues(
    em: SqlEntityManager,
    registered: CustomFieldOwnerClass,
    workspace: string,
    definitionId: string,
    limit: number,
  ) {
    // QueryBuilder includes soft-deleted rows hidden by default ORM filters.
    const batch = em
      .createQueryBuilder(registered)
      .select("id")
      .where({
        workspace: workspace,
        customFields: { $hasKey: definitionId },
      })
      .orderBy({ id: "asc" })
      .limit(limit)
      .setLockMode(LockMode.PESSIMISTIC_WRITE);
    const [column] =
      em.getMetadata(registered).properties.customFields.fieldNames;
    const { affectedRows } = await em
      .createQueryBuilder(registered)
      .with("cleanup_batch", batch, { columns: ["owner_id"] })
      .update({ customFields: raw("?? - ?::text", [column, definitionId]) })
      .where({
        workspace: workspace,
        id: { $in: raw("select owner_id from cleanup_batch") },
      })
      // An explicit RETURNING prevents MikroORM from returning the raw-updated JSON.
      .returning("id")
      .execute("run");
    return affectedRows;
  }
}
