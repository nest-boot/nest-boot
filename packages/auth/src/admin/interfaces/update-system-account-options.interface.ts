/** Mutable fields on an independent system identity. */
export interface UpdateSystemAccountOptions {
  name?: string;
  enabled?: boolean;
  permissions?: readonly string[] | null;
}
