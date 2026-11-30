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
 * @template Field - The GraphQL field name (for replacement options)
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
 * const options: FieldOptions<User, "string", "authorName"> = {
 *   field: "authorName",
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
> =
  | SimpleFieldOptions<Entity, Type, Field>
  | ReplacementFieldOptions<Entity, Type, Field>
  | ReplacementFunctionFieldOptions<Entity, Type, Field>;
