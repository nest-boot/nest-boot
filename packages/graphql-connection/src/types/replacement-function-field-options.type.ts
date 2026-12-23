import type { ObjectQuery } from "@mikro-orm/core";
import type { SnakeCaseIdentifier } from "@nest-boot/common";
import type {
  BaseFieldOptions as FilterBaseFieldOptions,
  FieldType,
} from "mikro-orm-filter-query-schema";

import type { BaseFieldOptions } from "../interfaces/base-field-options.interface.js";
import type { ConnectionReplacementArgs } from "./connection-replacement-args.type.js";

/**
 * Options for a field with a replacement callback function.
 *
 * Use this for complex field mappings that require runtime logic.
 * @template Entity - The entity type
 * @template Type - The field type
 * @template Field - The entity path hint for fulltext mapping
 * @template FieldName - The `snake_case` connection field name
 * @template IsArray - Whether the field supports array operators
 */
export type ReplacementFunctionFieldOptions<
  Entity extends object,
  Type extends FieldType = never,
  Field extends string = never,
  FieldName extends string = never,
  IsArray extends boolean = boolean,
> = FilterBaseFieldOptions<Entity, Type, Field> &
  BaseFieldOptions & {
    /** Filter callbacks do not supply an entity path for ordering. */
    sortable?: false;
    field: FieldName & SnakeCaseIdentifier<FieldName>;
    array?: IsArray;
    replacement: (
      args: ConnectionReplacementArgs<Type, IsArray>,
    ) => ObjectQuery<Entity>;
  };
