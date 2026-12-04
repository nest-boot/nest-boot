import type { Type } from "@nestjs/common";

import type { BaseEntity } from "../entities/base.entity.js";
import type { EntityRepository } from "../repositories/entity.repository.js";

/** Constructor type for an {@link EntityRepository} subclass. */
export type EntityRepositoryConstructor<Entity extends BaseEntity = any> = Type<
  EntityRepository<Entity>
>;
