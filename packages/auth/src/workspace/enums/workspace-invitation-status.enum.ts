import { registerEnumType } from "@nest-boot/graphql";

/** Workspace invitation status. */
export enum WorkspaceInvitationStatus {
  /** Accepted. */
  ACCEPTED = "accepted",
  /** Canceled. */
  CANCELED = "canceled",
  /** Pending. */
  PENDING = "pending",
  /** Rejected. */
  REJECTED = "rejected",
}

registerEnumType(WorkspaceInvitationStatus, {
  name: "WorkspaceInvitationStatus",
  description: "Lifecycle state of an email invitation to join a workspace.",
  valuesMap: {
    ACCEPTED: {
      description:
        "Invitation has been accepted by the invitee and converted into a workspace membership.",
    },
    CANCELED: {
      description: "Invitation was revoked before being accepted or rejected.",
    },
    PENDING: {
      description: "Invitation is awaiting a response from the invitee.",
    },
    REJECTED: {
      description: "Invitation was declined by the invitee.",
    },
  },
});
