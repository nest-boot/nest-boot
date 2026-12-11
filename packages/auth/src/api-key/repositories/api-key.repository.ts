import type { EntityData, FilterObject } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { EntityRepository, Repository } from "@nest-boot/database";

import { ApiKey } from "../entities/api-key.entity.js";

@Repository(ApiKey, { autoLoadEntity: false })
export class ApiKeyRepository extends EntityRepository<ApiKey> {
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
