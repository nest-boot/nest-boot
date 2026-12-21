import type { DeferMode } from "@mikro-orm/core";

import type { TenantReferentialAction } from "../types/tenant-referential-action.type.js";

/** Options for `@TenantManyToOne()`. */
export interface TenantManyToOneOptions {
  /** Whether the relation can be `null`. Defaults to `false`. */
  nullable?: boolean;
  /** Local SQL column name for the referenced entity's primary key. Defaults to `<snake_case(propertyName)>_id`. */
  fieldName?: string;
  /** Shared tenant SQL column name on both tables. Defaults to `"tenant_id"`. */
  tenantFieldName?: string;
  /** Foreign-key `ON DELETE` action. Defaults to `"no action"` when nullable, otherwise PostgreSQL's default. */
  deleteRule?: TenantReferentialAction;
  /** Foreign-key `ON UPDATE` action. Defaults to `"no action"`. */
  updateRule?: TenantReferentialAction;
  /** Whether to create the PostgreSQL foreign-key constraint. Defaults to `true`. */
  createForeignKeyConstraint?: boolean;
  /** PostgreSQL constraint deferrability mode. */
  deferMode?: DeferMode;
  /** Custom PostgreSQL foreign-key constraint name. */
  foreignKeyName?: string;
  /** Create an index on the relation columns. */
  index?: boolean | string;
  /** Hide property from serialized output. */
  hidden?: boolean;
  /** Load relation lazily. */
  lazy?: boolean;
  /** SQL comment for the referenced ID column. The shared tenant column keeps its own comment in DatabaseModule. */
  comment?: string;
}
