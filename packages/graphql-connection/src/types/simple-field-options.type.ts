import type { SnakeCaseIdentifier } from "@nest-boot/common";
import type {
  FieldType,
  SimpleFieldOptions as FilterSimpleFieldOptions,
} from "mikro-orm-filter-query-schema";

import type { BaseFieldOptions } from "../interfaces/base-field-options.interface.js";
import type { SortableTarget } from "./sortable-target.type.js";

/**
 * Options for a simple field with direct entity property mapping.
 * @template Entity - The entity type
 * @template Type - The field type used for filtering and cursor validation
 * @template Field - The entity path hint for fulltext mapping
 * @template FieldName - The `snake_case` connection field name (used when `Entity` has a string index signature)
 */
export type SimpleFieldOptions<
  Entity extends object,
  Type extends FieldType = never,
  Field extends string = never,
  FieldName extends string = never,
> = FilterSimpleFieldOptions<Entity, Type, Field> &
  BaseFieldOptions &
  SortableTarget<Entity, NoInfer<Type>, "field"> & {
    field: string extends keyof Entity
      ? FieldName & SnakeCaseIdentifier<FieldName>
      : SnakeCaseIdentifier<Extract<keyof Entity, string>>;
    replacement?: never;
  };
