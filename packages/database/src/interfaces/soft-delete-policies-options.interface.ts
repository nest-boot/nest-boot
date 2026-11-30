/** Options for the pair of native restrictive soft-delete policies. */
export interface SoftDeletePoliciesOptions {
  /** Nullable soft-delete property. Defaults to deletedAt. */
  property?: string;
}
