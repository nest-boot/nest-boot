import type { AuthSendWorkspaceInvitationEmail } from "../types/auth-send-workspace-invitation-email.type.js";

/** Workspace lifecycle callbacks. */
export interface AuthModuleWorkspaceOptions {
  /** Sends the invitation link through an application-defined delivery flow. */
  sendWorkspaceInvitationEmail?: AuthSendWorkspaceInvitationEmail;
}
