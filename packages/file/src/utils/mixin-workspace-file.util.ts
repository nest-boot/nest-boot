import type { EntityCtor } from "@mikro-orm/core";
import { mixinWorkspace } from "@nest-boot/auth";
import type { BaseEntity } from "@nest-boot/database";

import { mixinFile } from "./mixin-file.util.js";

/**
 * @param base - Abstract entity to extend.
 * @returns An abstract entity with workspace and file relations.
 */
export function mixinWorkspaceFile<TBase extends EntityCtor<BaseEntity>>(
  base: TBase,
) {
  return mixinFile(mixinWorkspace(base), "workspace");
}
