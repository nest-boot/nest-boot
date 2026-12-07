/** Enabled file ownership scopes for ORM schema and discovery registration. */
export interface FileMappingOptions {
  /** Whether user-owned files and references are enabled. Defaults to `true`. */
  user?: boolean;

  /** Whether workspace-owned files and references are enabled. Defaults to `true`. */
  workspace?: boolean;
}
