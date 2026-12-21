import type {
  EntityClass,
  EntityData,
  FilterObject,
  RequiredEntityData,
} from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { EntityRepository, Repository } from "@nest-boot/database";

import { ApiKey } from "../entities/api-key.entity.js";

@Repository(ApiKey, { autoLoadEntity: false })
export class ApiKeyRepository extends EntityRepository<ApiKey> {
  /**
   * Creates the concrete STI record in the current transaction.
   * @template Key - Credential subtype selected by the scoped service.
   * @param entity - Class with the appropriate owner relation.
   * @param data - Credential and owner to persist.
   * @returns New credential for authorization before flush.
   */
  createScoped<Key extends ApiKey>(
    entity: EntityClass<Key>,
    data: RequiredEntityData<Key>,
  ): Key {
    return this.getEntityManager().create<Key>(entity, data);
  }

  async updateReturningTimestamp(
    em: SqlEntityManager,
    where: FilterObject<ApiKey>,
    data: EntityData<ApiKey>,
  ) {
    const condition = await em.applyFilters(ApiKey, where, {}, "update");
    const row = await em
      .createQueryBuilder(ApiKey)
      .update(data)
      .where((condition ?? where) as FilterObject<ApiKey>)
      .returning("updatedAt")
      .execute<{ updatedAt: Date | string } | undefined>("get");
    return row && { updatedAt: new Date(row.updatedAt) };
  }
}
