import type { FindOptions, PopulatePath } from "@mikro-orm/core";

import type { BaseEntity } from "../entities/base.entity.js";

/** Options for {@link EntityRepository.chunkById}, excluding offset and orderBy (managed internally). */
export type ChunkByIdOptions<
  Entity extends BaseEntity,
  Hint extends string = never,
  Fields extends string = PopulatePath.ALL,
  Excludes extends string = never,
> = Omit<FindOptions<Entity, Hint, Fields, Excludes>, "offset" | "orderBy">;
