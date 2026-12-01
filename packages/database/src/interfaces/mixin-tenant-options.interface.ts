import type { MixinTenantPropertyOptions } from "../types/mixin-tenant-property-options.type.js";
import type { TenantPolicyOptions } from "./tenant-policy-options.interface.js";

/** Configuration for `mixinTenant`. */
export interface MixinTenantOptions<
  TTenant extends object = object,
  TProperty extends string = "tenant",
> {
  /**
   * MikroORM `ManyToOne` options (with `entity` specifying the tenant entity,
   * `name` specifying the entity property name, `fieldName` for a custom SQL
   * column name, and `createForeignKeyConstraint: false` to omit the FK).
   */
  property: MixinTenantPropertyOptions<TTenant, TProperty>;
  /** Additional property decorators applied to the tenant property. */
  decorators?: PropertyDecorator[];
  /**
   * Native PostgreSQL RLS policy configuration (`command: "all"`, `roles: ["authenticated"]`).
   * Pass `false` to disable the policy, or `{ variable }` to customize the session variable.
   */
  policy?: boolean | TenantPolicyOptions;
}
