export interface GraphiQLOptions {
  /** GraphQL endpoint. Defaults to the application's configured GraphQL path. */
  url?: string;
  /** Default request headers. Values in the editor take precedence. */
  headers?: Record<string, string>;
  /**
   * This prop toggles if the contents of the headers editor are persisted in
   * storage.
   * @default true
   */
  shouldPersistHeaders?: boolean;
  /**
   * Toggle if the headers editor should be shown inside the editor tools.
   * @default true
   */
  isHeadersEditorEnabled?: boolean;
  /**
   * If `true`, the schema documentation will include deprecated input field
   * and argument values. When introspecting the schema, deprecated values
   * will be included.
   * @default false
   */
  inputValueDeprecation?: boolean;
}
