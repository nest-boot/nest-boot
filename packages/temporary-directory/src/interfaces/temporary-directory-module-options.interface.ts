import type { FilenamePrefix } from "@nest-boot/common";

/**
 * Settings for request-scoped temporary directories.
 * @template Prefix - Candidate request directory prefix.
 */
export interface TemporaryDirectoryModuleOptions<
  Prefix extends string = string,
> {
  /** Prefix of each unique request directory under the system temp directory. Defaults to "nest-boot-". */
  prefix?: Prefix & FilenamePrefix<Prefix>;
}
