import { ApiKey } from "../api-key/entities/api-key.entity.js";
import { SystemAccount } from "../api-key/entities/system-account.entity.js";
import { SystemApiKeyEntity } from "../api-key/entities/system-api-key.entity.js";
import { UserApiKeyEntity } from "../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../api-key/entities/workspace-api-key.entity.js";
import { BaseApiKeySchema } from "../api-key/utils/create-base-api-key-schema.util.js";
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
  BaseApiKeySchema,
  ApiKey,
  UserApiKeyEntity,
  WorkspaceApiKeyEntity,
  SystemApiKeyEntity,
  SystemAccount,
];

/** Workspace entities, registered only when `features.workspace.enabled` is true. */
export const workspaceEntities = [
  Workspace,
  WorkspaceMember,
  WorkspaceInvitation,
];
