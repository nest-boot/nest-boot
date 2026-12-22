import type { EntityClass, EntityData, FilterObject } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { EntityRepository, Repository } from "@nest-boot/database";

import { ApiKey } from "../entities/api-key.entity.js";

@Repository(ApiKey, { autoLoadEntity: false })
export class ApiKeyRepository extends EntityRepository<ApiKey> {
  /**
   * Reads the current state of the same subtype after a conditional write missed.
   * @param entity - Credential subtype targeted by the write.
   * @param id - Identifier of the credential.
   * @returns The fresh credential or null when it is no longer visible.
   */
  async findAfterConcurrentWrite(entity: EntityClass<ApiKey>, id: string) {
    return await this.em.findOne(
      entity,
      { id },
      { refresh: true, disableIdentityMap: true },
    );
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
      // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Return the database timestamp from the same conditional write.
      .update(data)
      .where((condition ?? where) as FilterObject<ApiKey>)
      .returning("updatedAt")
      .execute<{ updatedAt: Date | string } | undefined>("get");
    return row && { updatedAt: new Date(row.updatedAt) };
  }
}
