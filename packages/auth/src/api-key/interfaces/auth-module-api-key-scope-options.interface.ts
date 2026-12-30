/** Credential defaults and grant limits for one API-key owner type. */
export interface AuthModuleApiKeyScopeOptions<
  Permission extends string = string,
> {
  enabled: boolean;
  /** Literal prefix, including separators. Defaults to uak_ for user keys, wak_ for member keys, or sak_ for system-account keys. */
  defaultPrefix?: string;
  /** Permissions used only when creation omits permissions. Defaults to an empty list. */
  defaultPermissions?: readonly Permission[];
  /** Ceiling for explicit permission selections; empty user/member key permissions inherit owner grants, while empty system-account key permissions grant nothing. */
  allowedPermissions?: readonly Permission[];
}
