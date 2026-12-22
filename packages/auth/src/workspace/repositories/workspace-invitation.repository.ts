import { EntityRepository, Repository } from "@nest-boot/database";

import type { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";

@Repository(WorkspaceInvitation, { autoLoadEntity: false })
export class WorkspaceInvitationRepository extends EntityRepository<WorkspaceInvitation> {
  /**
   * Changes a pending invitation without overwriting a concurrent response.
   * @param match - The invitation ID or the unique pending email and workspace pair.
   * @param status - Terminal status to apply.
   * @returns One if the invitation was still pending and matched the scope, zero otherwise.
   */
  closePending(
    match:
      | { id: string; workspace?: Workspace; email?: string }
      | { workspace: Workspace; email: string },
    status: "canceled" | "rejected",
  ) {
    // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Match scope and pending status atomically without an extra lock query.
    return this.nativeUpdate({ ...match, status: "pending" }, { status });
  }
}
