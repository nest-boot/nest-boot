import type { FilterQuery } from "@mikro-orm/core";
import type { SnakeCaseIdentifier } from "@nest-boot/common";
import type {
  FieldType,
  ReplacementCallbackArgs,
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
 * @template Field - The entity path hint for fulltext mapping
 * @template FieldName - The `snake_case` connection field name
 */
export type ReplacementFunctionFieldOptions<
  Entity extends object,
  Type extends FieldType = never,
  Field extends string = never,
  FieldName extends string = never,
> = FilterReplacementCallbackFieldOptions<Entity, Type, Field> &
  BaseFieldOptions &
  SortableFieldOptions & {
    field: FieldName & SnakeCaseIdentifier<FieldName>;
    replacement: (args: ReplacementCallbackArgs<Type>) => FilterQuery<Entity>;
  };
