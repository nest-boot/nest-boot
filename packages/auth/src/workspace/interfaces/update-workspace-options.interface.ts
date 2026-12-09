/** Input accepted when updating a workspace. */
export interface UpdateWorkspaceOptions {
  /** New workspace display name. */
  name?: string;
  /** New workspace URL slug. */
  slug?: string;
  /** New IANA time zone. */
  timezone?: string;
  /** New ISO 639-1 language code. */
  language?: string;
}
