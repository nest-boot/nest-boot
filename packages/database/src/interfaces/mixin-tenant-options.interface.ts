import type { BaseEntity } from "../entities/base.entity.js";
import type { MixinTenantPropertyOptions } from "../types/mixin-tenant-property-options.type.js";
import type { TenantPolicyOptions } from "./tenant-policy-options.interface.js";

/** Configuration for `mixinTenant`. */
export interface MixinTenantOptions<
  TTenant extends BaseEntity = BaseEntity,
  TProperty extends string = "tenant",
  TNullable extends boolean | undefined = false | undefined,
> {
  /**
   * Tenant `ManyToOne` configuration (`entity` specifies the `BaseEntity` tenant,
   * `name` specifies the property name, `nullable` makes the FK nullable, and
   * `createForeignKeyConstraint: false` omits the FK).
   */
  property: MixinTenantPropertyOptions<TTenant, TProperty, TNullable>;
  /** Additional property decorators applied to the tenant property. */
  decorators?: PropertyDecorator[];
  /**
   * Native PostgreSQL RLS policy configuration (`command: "all"`, `roles: ["authenticated"]`).
   * Pass `false` to disable the policy, or `{ variable }` to customize the session variable.
   */
  policy?: boolean | TenantPolicyOptions;
}
