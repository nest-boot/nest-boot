import type { SnakeCaseIdentifier } from "@nest-boot/common";
import type {
  FieldType,
  SimpleFieldOptions as FilterSimpleFieldOptions,
} from "mikro-orm-filter-query-schema";

import type { BaseFieldOptions } from "../interfaces/base-field-options.interface.js";
import type { SortableFieldOptions } from "../interfaces/sortable-field-options.interface.js";

/**
 * Options for a simple field with direct entity property mapping.
 * @template Entity - The entity type
 * @template Type - The field type ("string", "number", "boolean", or "date")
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
  SortableFieldOptions & {
    field: string extends keyof Entity
      ? FieldName & SnakeCaseIdentifier<FieldName>
      : SnakeCaseIdentifier<Extract<keyof Entity, string>>;
    replacement?: never;
  };
