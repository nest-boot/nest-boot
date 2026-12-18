import type { GraphQLEnumOptions } from "@nest-boot/graphql";

/**
 * Workspace member status.
 */
export enum WorkspaceMemberStatus {
  /** Active. */
  ACTIVE = "ACTIVE",
  /** Disabled. */
  DISABLED = "DISABLED",
}

/** GraphQL documentation for WorkspaceMemberStatus. */
export const workspaceMemberStatusEnum = {
  type: WorkspaceMemberStatus,
  name: "WorkspaceMemberStatus",
  description:
    "Whether a workspace member identity is active or administratively disabled.",
  valuesMap: {
    ACTIVE: {
      description:
        "Member is active and can access workspace resources according to assigned roles and permissions.",
    },
    DISABLED: {
      description:
        "Member is suspended from accessing the workspace while preserving historical audit attribution.",
    },
  },
} satisfies GraphQLEnumOptions;
