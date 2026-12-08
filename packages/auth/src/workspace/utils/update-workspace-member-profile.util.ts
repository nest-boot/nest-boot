import { type EntityManager, Reference } from "@mikro-orm/core";
import { BadRequestException } from "@nestjs/common";

import { authorize } from "../../common/utils/authorize.util.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import type { WorkspaceMember } from "../entities/workspace-member.entity.js";
import type { UpdateWorkspaceMemberOptions } from "../interfaces/update-workspace-member-options.interface.js";
import { mutateLockedWorkspaceMember } from "./mutate-locked-workspace-member.util.js";

/**
 * Validates and persists profile field updates on a locked workspace member.
 * @param em - Entity manager used for persistence.
 * @param member - Resolved workspace membership to update.
 * @param input - Requested profile and active status changes.
 * @param assertCanCommit - Guard verifying self-authorization changes commit outside an outer transaction.
 * @returns Updated workspace membership.
 */
export async function updateWorkspaceMemberProfile(
  em: EntityManager,
  member: WorkspaceMember,
  input: UpdateWorkspaceMemberOptions,
  assertCanCommit: (member: WorkspaceMember) => void,
): Promise<WorkspaceMember> {
  const workspace = Reference.unwrapReference(member.workspace);
  assertCurrentWorkspace(workspace);
  authorize("write", member);
  if ("roles" in input || "permissions" in input) {
    throw new BadRequestException(
      "Use setWorkspaceMemberRoles or setWorkspaceMemberPermissions to update authorization fields",
    );
  }
  if (
    input.name !== undefined &&
    (typeof input.name !== "string" || !input.name.trim())
  ) {
    throw new BadRequestException("WorkspaceMember name must not be empty");
  }
  const normalizedEmail = input.email?.trim().toLowerCase() ?? null;
  const email =
    input.email === undefined
      ? undefined
      : normalizedEmail === ""
        ? null
        : normalizedEmail;
  const changes = {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(email !== undefined ? { email } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
  };
  const assertCanUpdateFields = (target: WorkspaceMember) => {
    for (const field of Object.keys(changes)) {
      authorize("write", target, field);
    }
  };
  assertCanUpdateFields(member);
  assertCanCommit(member);
  return await mutateLockedWorkspaceMember({
    em,
    workspace,
    member,
    action: "write",
    refresh: true,
    mutate: (tx, lockedWorkspaceMember) => {
      assertCanUpdateFields(lockedWorkspaceMember);
      tx.assign(lockedWorkspaceMember, changes);
    },
  });
}
