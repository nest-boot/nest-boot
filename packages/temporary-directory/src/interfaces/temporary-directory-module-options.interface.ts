/** Settings for request-scoped temporary directories. */
export interface TemporaryDirectoryModuleOptions {
  /** Directory name under the operating system's temporary directory. Defaults to "nest-boot". */
  baseDir?: string;
}
