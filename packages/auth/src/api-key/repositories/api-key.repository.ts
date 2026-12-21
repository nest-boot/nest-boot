import type { EntityClass, EntityData, FilterObject } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { EntityRepository, Repository } from "@nest-boot/database";

import { ApiKey } from "../entities/api-key.entity.js";

@Repository(ApiKey, { autoLoadEntity: false })
export class ApiKeyRepository extends EntityRepository<ApiKey> {
  /**
   * @template Key - Concrete STI subtype.
   * @param entity - Credential class for the requested scope.
   * @returns Repository bound to the current request or transaction.
   */
  scoped<Key extends ApiKey>(entity: EntityClass<Key>): EntityRepository<Key> {
    return new EntityRepository(this.getEntityManager(), entity);
  }

  async updateReturningTimestamp(
    em: SqlEntityManager,
    entity: EntityClass<ApiKey>,
    where: FilterObject<ApiKey>,
    data: EntityData<ApiKey>,
  ) {
    const condition = await em.applyFilters(entity, where, {}, "update");
    const row = await em
      .createQueryBuilder(entity)
      .update(data)
      .where((condition ?? where) as FilterObject<ApiKey>)
      .returning("updatedAt")
      .execute<{ updatedAt: Date | string } | undefined>("get");
    return row && { updatedAt: new Date(row.updatedAt) };
  }
}
