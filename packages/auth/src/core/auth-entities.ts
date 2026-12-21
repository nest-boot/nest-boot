import { SystemAccount } from "../api-key/entities/system-account.entity.js";
import { SystemApiKey } from "../api-key/entities/system-api-key.entity.js";
import { UserApiKey } from "../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../api-key/entities/workspace-api-key.entity.js";
import { createApiKeySchema } from "../api-key/utils/create-api-key-schema.util.js";
import { Workspace } from "../workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "../workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../workspace/entities/workspace-member.entity.js";
import { Account } from "./entities/account.entity.js";
import { Session } from "./entities/session.entity.js";
import { User } from "./entities/user.entity.js";
import { Verification } from "./entities/verification.entity.js";

/** Low-level classes for the complete auth graph; use AuthModule for feature-scoped ORM registration. */
export const entities = [
  User,
  Account,
  Session,
  Verification,
  createApiKeySchema(),
  UserApiKey,
  WorkspaceApiKey,
  SystemApiKey,
  SystemAccount,
];

/** Workspace entities, registered only when `features.workspace.enabled` is true. */
export const workspaceEntities = [
  Workspace,
  WorkspaceMember,
  WorkspaceInvitation,
];
