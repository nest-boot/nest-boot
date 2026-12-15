/**
 * Isolate OAuth data from application database roles.
 * @returns Owner-only RLS policies used by Better Auth storage.
 */
export function oauthPolicies() {
  return [
    {
      command: "all" as const,
      roles: ["anonymous", "authenticated"],
      using: () => "false",
      check: () => "false",
    },
  ];
}
