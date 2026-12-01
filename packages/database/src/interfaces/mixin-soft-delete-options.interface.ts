export interface MixinSoftDeleteOptions {
  /** Additional property decorators applied to `deletedAt`. */
  decorators?: PropertyDecorator[];
  /** Whether to attach restrictive soft-delete RLS policies. Defaults to `true`. */
  policies?: boolean;
}
