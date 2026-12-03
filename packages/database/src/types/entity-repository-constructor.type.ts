import type { Type } from "@nestjs/common";

import type { EntityRepository } from "../repositories/entity.repository.js";

/** Constructor type for an {@link EntityRepository} subclass. */
export type EntityRepositoryConstructor<Entity extends object = any> = Type<
  EntityRepository<Entity>
>;
