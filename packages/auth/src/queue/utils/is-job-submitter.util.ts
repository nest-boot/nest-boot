import { isDeepStrictEqual } from "node:util";

import type { JobHeaders } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";

import { User } from "../../core/entities/user.entity.js";
import type { WorkspaceService } from "../../workspace/services/workspace.service.js";
import { currentJobSubmitter } from "./current-job-submitter.util.js";

/**
 * Compares submission identity without granting access to other workspace history.
 * @param auth - Authorization headers from the producer result.
 * @param workspaces - Workspace scope resolver for workspace-only providers.
 * @returns Whether this request owns the submission receipt.
 */
export function isJobSubmitter(
  auth: JobHeaders,
  workspaces?: Pick<WorkspaceService, "getCurrentWorkspace"> | null,
): boolean {
  if (!RequestContext.isActive()) {
    return false;
  }
  // A custom provider may scope a receipt solely to a user or workspace.
  // Never fall back to that broader scope for a composite identity.
  if (Object.keys(auth).length > 1) {
    return isDeepStrictEqual(auth, currentJobSubmitter());
  }
  const userId = auth["auth-user-id"];
  if (userId) {
    return userId === RequestContext.get(User)?.id;
  }
  const workspaceId = auth["auth-workspace-id"];
  return !!workspaceId && workspaceId === workspaces?.getCurrentWorkspace()?.id;
}
