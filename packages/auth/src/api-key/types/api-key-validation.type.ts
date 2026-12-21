import type { User } from "../../core/entities/user.entity.js";
import type { Workspace } from "../../workspace/entities/workspace.entity.js";
import type { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import type { SystemAccount } from "../entities/system-account.entity.js";
import type { SystemApiKey } from "../entities/system-api-key.entity.js";
import type { UserApiKey } from "../entities/user-api-key.entity.js";
import type { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import type { ApiKeyRecord } from "./api-key-record.type.js";

/** Verified credential metadata and the identity represented by the key. */
export type ApiKeyValidation =
  | { apiKey: ApiKeyRecord<UserApiKey>; user: User }
  | {
      apiKey: ApiKeyRecord<WorkspaceApiKey>;
      workspace: Workspace;
      member: WorkspaceMember;
      /** Service account members have no login user. */
      user: User | null;
    }
  | { apiKey: ApiKeyRecord<SystemApiKey>; systemAccount: SystemAccount };
