import type { EntityCtor, ManyToOneOptions } from "@mikro-orm/core";

/** MikroORM ManyToOne property options for `mixinTenant`. */
export type MixinTenantPropertyOptions<
  TTenant extends object = object,
  TProperty extends string = "tenant",
> = Omit<
  ManyToOneOptions<object, TTenant>,
  | "entity"
  | "name"
  | "ref"
  | "nullable"
  | "mapToPk"
  | "targetKey"
  | "joinColumns"
  | "fieldNames"
  | "columnTypes"
  | "index"
  | "unique"
  | "default"
  | "defaultRaw"
> & {
  /** Target tenant entity class mapped as a `ManyToOne` reference (`Ref<TTenant>`). */
  entity: () => EntityCtor<TTenant>;
  /** Entity property name. Defaults to `"tenant"`. Use `fieldName` for a custom SQL column name. */
  name?: TProperty;
};
