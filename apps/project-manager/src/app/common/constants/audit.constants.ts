/** UUID of the current workspace member, or null for system writes. */
export const MEMBER_ID_DEFAULT =
  "(NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid";
