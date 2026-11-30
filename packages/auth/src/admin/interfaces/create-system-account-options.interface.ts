/** Input shared by programmatic and GraphQL system-account management. */
export interface CreateSystemAccountOptions {
  name: string;
  permissions?: readonly string[] | null;
}
