import type { WorkspaceInvitationStatus } from "../enums/workspace-invitation-status.enum.js";

/** Workspace-invitation states understood by the built-in auth services. */
export type AuthWorkspaceInvitationStatus = `${WorkspaceInvitationStatus}`;
