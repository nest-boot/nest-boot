import type { EntityCtor } from "@mikro-orm/core";

import type { BaseEntity } from "../entities/base.entity.js";

/** Identity and policy of a tenant column declared by a tenant mixin. */
export interface TenantScope {
  /** Property holding the tenant reference. */
  readonly property: string;
  /** Physical foreign-key column shared by scoped relations. */
  readonly fieldName: string;
  /** Deferred tenant entity, resolved during discovery. */
  readonly entity: () => EntityCtor<BaseEntity>;
  /** Session variable used by the policy, or undefined for policy-free relations. */
  readonly variable?: string;
  /** Whether the tenant may be absent. */
  readonly nullable: boolean;
}
