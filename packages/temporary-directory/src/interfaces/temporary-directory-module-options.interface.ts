/** Settings for request-scoped temporary directories. */
export interface TemporaryDirectoryModuleOptions {
  /** Prefix of each unique request directory under the system temp directory. Defaults to "nest-boot-". */
  prefix?: string;
}
