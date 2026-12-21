import type { EntityCtor } from "@mikro-orm/core";
import { mixinUser } from "@nest-boot/auth";
import type { BaseEntity } from "@nest-boot/database";

import { mixinFile } from "./mixin-file.util.js";

/**
 * @param base - Abstract entity to extend.
 * @returns An abstract entity with user and file relations.
 */
export function mixinUserFile<TBase extends EntityCtor<BaseEntity>>(
  base: TBase,
) {
  return mixinFile(mixinUser(base), "user");
}
