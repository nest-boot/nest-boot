import { EntityRepository, Repository } from "@nest-boot/database";

import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";

@Repository(WorkspaceInvitation, { autoLoadEntity: false })
export class WorkspaceInvitationRepository extends EntityRepository<WorkspaceInvitation> {}
