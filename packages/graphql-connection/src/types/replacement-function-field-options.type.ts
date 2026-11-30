import type {
  FieldType,
  ReplacementCallbackFieldOptions as FilterReplacementCallbackFieldOptions,
} from "mikro-orm-filter-query-schema";

import type { BaseFieldOptions } from "../interfaces/base-field-options.interface.js";
import type { SortableFieldOptions } from "../interfaces/sortable-field-options.interface.js";

/**
 * Options for a field with a replacement callback function.
 *
 * Use this for complex field mappings that require runtime logic.
 * @template Entity - The entity type
 * @template Type - The field type
 */
export type ReplacementFunctionFieldOptions<
  Entity extends object,
  Type extends FieldType = never,
  Field extends string = never,
> = FilterReplacementCallbackFieldOptions<Entity, Type, Field> &
  BaseFieldOptions &
  SortableFieldOptions;
