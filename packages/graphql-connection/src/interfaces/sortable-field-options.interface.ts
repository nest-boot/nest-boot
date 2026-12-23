/**
 * Options for fields that can be sorted.
 */
export interface SortableFieldOptions {
  /**
   * Whether this field can be used for ordering results.
   * Only persisted, non-lazy scalar properties on this entity can be ordered.
   */
  sortable?: boolean;
}
