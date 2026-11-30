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
 */
export type SimpleFieldOptions<
  Entity extends object,
  Type extends FieldType = never,
  Field extends string = never,
> = FilterSimpleFieldOptions<Entity, Type, Field> &
  BaseFieldOptions &
  SortableFieldOptions;
