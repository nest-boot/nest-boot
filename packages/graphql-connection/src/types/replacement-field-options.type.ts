import type { SnakeCaseIdentifier } from "@nest-boot/common";
import type {
  FieldType,
  ReplacementFieldOptions as FilterReplacementFieldOptions,
} from "mikro-orm-filter-query-schema";

import type { BaseFieldOptions } from "../interfaces/base-field-options.interface.js";
import type { SortableFieldOptions } from "../interfaces/sortable-field-options.interface.js";

/**
 * Options for a field with a replacement property path.
 *
 * Use this when the `snake_case` connection field name differs from the entity property path.
 * @template Entity - The entity type
 * @template Type - The field type
 * @template Field - The target entity property path
 * @template FieldName - The `snake_case` connection field name
 */
export type ReplacementFieldOptions<
  Entity extends object,
  Type extends FieldType = never,
  Field extends string = never,
  FieldName extends string = never,
> = FilterReplacementFieldOptions<Entity, Type, Field> &
  BaseFieldOptions &
  SortableFieldOptions & {
    field: FieldName & SnakeCaseIdentifier<FieldName>;
  };
