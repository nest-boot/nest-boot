import type { DeferMode, EntityCtor } from "@mikro-orm/core";

import type { BaseEntity } from "../entities/base.entity.js";
import type { TenantReferentialAction } from "./tenant-referential-action.type.js";

/** Supported `ManyToOne` property options for `mixinTenant`. */
export type MixinTenantPropertyOptions<
  TTenant extends BaseEntity = BaseEntity,
  TProperty extends string = "tenant",
> = {
  /** Target `BaseEntity` tenant class mapped as a `ManyToOne` reference (`Ref<TTenant>`). */
  entity: () => EntityCtor<TTenant>;
  /** Foreign-key `ON DELETE` action. Defaults to `"cascade"`. */
  deleteRule?: TenantReferentialAction;
  /** Foreign-key `ON UPDATE` action. */
  updateRule?: TenantReferentialAction;
  /** Whether to create the PostgreSQL foreign-key constraint. Defaults to `true`. */
  createForeignKeyConstraint?: boolean;
  /** PostgreSQL constraint deferrability mode. */
  deferMode?: DeferMode;
  /** Custom PostgreSQL foreign-key constraint name. */
  foreignKeyName?: string;
  /** Hide property from serialized output. */
  hidden?: boolean;
  /** Load relation lazily. */
  lazy?: boolean;
  /** SQL column comment. */
  comment?: string;
} & ("tenant" extends TProperty
  ? {
      /** Entity property name (determines the `<snake_case(name)>_id` SQL column). Defaults to `"tenant"`. */
      name?: TProperty;
    }
  : {
      /** Entity property name (determines the `<snake_case(name)>_id` SQL column). */
      name: TProperty;
    });
