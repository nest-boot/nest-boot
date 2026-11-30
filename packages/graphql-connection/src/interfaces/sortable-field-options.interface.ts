/**
 * Options for fields that can be sorted.
 */
export interface SortableFieldOptions {
  /**
   * Whether this field can be used for ordering results.
   * When true, the field will be included in the OrderField enum.
   */
  sortable?: boolean;
}
