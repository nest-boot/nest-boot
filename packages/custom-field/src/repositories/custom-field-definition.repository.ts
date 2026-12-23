import { type EntityManager, LockMode, raw } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { EntityRepository, Repository } from "@nest-boot/database";
import DataLoader from "dataloader";

import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import type { CustomFieldOwnerClass } from "../types/custom-field-owner-class.type.js";

@Repository(CustomFieldDefinition)
export class CustomFieldDefinitionRepository extends EntityRepository<CustomFieldDefinition> {
  private readonly definitionLoaders = new WeakMap<
    EntityManager,
    Map<string, DataLoader<string, CustomFieldDefinition | null>>
  >();

  loadByKeys(workspace: string, ownerType: string, keys: string[]) {
    const em = this.em.getContext();
    let scopes = this.definitionLoaders.get(em);
    if (!scopes) {
      scopes = new Map();
      this.definitionLoaders.set(em, scopes);
    }
    const scope = `${workspace}:${ownerType}`;
    let loader = scopes.get(scope);
    if (!loader) {
      loader = new DataLoader<string, CustomFieldDefinition | null>(
        async (keys) => {
          const rows = await this.find({
            workspace,
            ownerType,
            deletedAt: null,
            key: { $in: [...new Set(keys)] },
          });
          const byKey = new Map(rows.map((d) => [d.key, d]));
          return keys.map((key) => byKey.get(key) ?? null);
        },
        // A later mutation in this request can rename or delete a definition.
        { cache: false },
      );
      scopes.set(scope, loader);
    }
    return Promise.all(keys.map((key) => loader.load(key)));
  }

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
      // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Remove the JSON key in a bounded CTE update without overwriting concurrent edits.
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
