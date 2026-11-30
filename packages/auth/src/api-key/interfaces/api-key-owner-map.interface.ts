import { User } from "../../core/entities/user.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SystemAccount } from "../entities/system-account.entity.js";

/** Concrete identity types supported by the native polymorphic owner. */
export interface ApiKeyOwnerMap {
  user: User;
  workspace_member: WorkspaceMember;
  system_account: SystemAccount;
}
