import { SystemApiKey } from "../objects/system-api-key.object.js";
import { UserApiKey } from "../objects/user-api-key.object.js";
import { WorkspaceApiKey } from "../objects/workspace-api-key.object.js";

const views = {
  user: UserApiKey,
  workspace_member: WorkspaceApiKey,
  system_account: SystemApiKey,
};

/**
 * Resolves the public credential type for authorization and GraphQL.
 * @param ownerType - Concrete identity kind.
 * @returns Public DTO constructor.
 * @internal
 */
export function getApiKeyView(ownerType: keyof typeof views) {
  return views[ownerType];
}
