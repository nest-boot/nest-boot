import type { EntityCtor, Ref } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { type BaseEntity, TenantManyToOne } from "@nest-boot/database";

import { UserFile } from "../entities/user-file.entity.js";
import { WorkspaceFile } from "../entities/workspace-file.entity.js";

interface ScopedFiles {
  workspace: WorkspaceFile;
  user: UserFile;
}
const cache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * @param base - The scoped abstract base supplied by the auth mixin.
 * @param scope - Tenant column shared with the file.
 * @returns A scoped base with a file relation. Business modules define the other end.
 */
export function mixinFile<
  TBase extends EntityCtor<BaseEntity>,
  S extends keyof ScopedFiles,
>(
  base: TBase,
  scope: S,
): EntityCtor<InstanceType<TBase> & { file: Ref<ScopedFiles[S]> }> & {
  readonly fileScope: S;
} {
  type Result = EntityCtor<
    InstanceType<TBase> & { file: Ref<ScopedFiles[S]> }
  > & { readonly fileScope: S };
  const cached = cache.get(base);
  if (cached) {
    return cached as Result;
  }
  abstract class Link extends base {
    static readonly fileScope = scope;
    declare file: Ref<ScopedFiles[S]>;
  }
  Object.defineProperty(Link, "name", { value: base.name + "WithFile" });
  TenantManyToOne<WorkspaceFile | UserFile>(
    () => (scope === "workspace" ? WorkspaceFile : UserFile),
    {
      tenantFieldName: scope + "_id",
      deleteRule: "cascade",
      index: true,
    },
  )(Link.prototype, "file");
  Entity({ abstract: true })(Link);
  cache.set(base, Link);
  return Link as unknown as Result;
}
