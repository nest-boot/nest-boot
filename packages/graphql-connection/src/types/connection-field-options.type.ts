import type { ObjectQuery } from "@mikro-orm/core";
import type { FieldType } from "mikro-orm-filter-query-schema";

import type { BaseFieldOptions } from "../interfaces/base-field-options.interface.js";
import type { ConnectionReplacementArgs } from "../interfaces/connection-replacement-args.interface.js";
import type { SortableFieldOptions } from "../interfaces/sortable-field-options.interface.js";

/**
 * Runtime field configuration stored after a field has been added.
 *
 * This intentionally avoids the public AutoPath-heavy field option types so
 * internal maps can be passed around without repeatedly expanding entity paths.
 * @template Entity - The entity type
 */
export type ConnectionFieldOptions<Entity extends object> = BaseFieldOptions &
  SortableFieldOptions & {
    /**
     * The field name used in connection filter and search input.
     */
    field: string;

    /**
     * The field data type.
     */
    type: FieldType;

    /**
     * Whether this field represents an array type.
     */
    array?: boolean;

    /**
     * Enables tokenized `$fulltext`; a string path maps it to that property.
     */
    fulltext?: boolean | string;

    /**
     * Enables `$prefix` for string prefix searches.
     */
    prefix?: boolean;

    /**
     * Optional field replacement path or callback.
     */
    replacement?:
      | string
      | ((args: ConnectionReplacementArgs<FieldType>) => ObjectQuery<Entity>);
  };
