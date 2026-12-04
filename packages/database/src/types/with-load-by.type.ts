import type {
  FindOneOrFailOptions,
  FromEntityType,
  Loaded,
} from "@mikro-orm/core";

import type { BaseEntity } from "../entities/base.entity.js";
import type { LoadablePropertyKey } from "./loadable-property-key.type.js";

/** Batched property lookup methods added to an `EntityRepository` subclass by `mixinLoadBy`. */
export type WithLoadBy<
  Entity extends BaseEntity,
  Key extends LoadablePropertyKey<Entity>,
> = Record<
  `loadBy${Capitalize<Key>}`,
  (
    value: NonNullable<FromEntityType<Entity>[Key]>,
  ) => Promise<Loaded<Entity> | null>
> &
  Record<
    `loadBy${Capitalize<Key>}OrFail`,
    (
      value: NonNullable<FromEntityType<Entity>[Key]>,
      options?: Pick<FindOneOrFailOptions<Entity>, "failHandler">,
    ) => Promise<Loaded<Entity>>
  >;
