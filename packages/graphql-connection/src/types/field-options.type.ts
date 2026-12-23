import type { FieldType } from "mikro-orm-filter-query-schema";

import type { ReplacementFieldOptions } from "./replacement-field-options.type.js";
import type { ReplacementFunctionFieldOptions } from "./replacement-function-field-options.type.js";
import type { SimpleFieldOptions } from "./simple-field-options.type.js";

/**
 * Union type of all field option types.
 *
 * This is the type used when adding fields to a ConnectionBuilder.
 * @template Entity - The entity type
 * @template Type - The field type
 * @template Field - The target entity property path
 * @template FieldName - The `snake_case` connection field name
 * @template Target - Entity property inferred from a replacement path
 * @template IsArray - Whether the field supports array operators
 * @example Simple field
 * ```typescript
 * const options: FieldOptions<User, "string"> = {
 *   field: "name",
 *   type: "string",
 *   filterable: true,
 *   sortable: true,
 * };
 * ```
 * @example Replacement field
 * ```typescript
 * const options: FieldOptions<User, "string", "author.name", "author_name"> = {
 *   field: "author_name",
 *   type: "string",
 *   replacement: "author.name",
 *   filterable: true,
 * };
 * ```
 */
export type FieldOptions<
  Entity extends object,
  Type extends FieldType = never,
  Field extends string = never,
  FieldName extends string = never,
  Target extends string = string,
  IsArray extends boolean = boolean,
> =
  | SimpleFieldOptions<Entity, Type, Field, FieldName>
  | (ReplacementFieldOptions<Entity, Type, Field, FieldName> & {
      replacement: Target;
    })
  | ReplacementFunctionFieldOptions<Entity, Type, Field, FieldName, IsArray>;
