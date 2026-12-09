/**
 * Base options shared by all field types.
 */
export interface BaseFieldOptions {
  /**
   * Whether this field can be used in filter queries.
   * @default true
   */
  filterable?: boolean;

  /** Preserve calendar dates when filtering a PostgreSQL `date` field. Applies to fields with `type: "date"`. */
  calendarDate?: boolean;

  /**
   * Whether this field is included in text search queries.
   * Only applicable to string fields.
   *
   * When combined with `fulltext: "fieldPath"`, search queries use
   * `$fulltext` on the configured full-text field path. Full-text operands
   * are automatically segmented with the database tokenizer in the filter schema.
   */
  searchable?: boolean;
}
