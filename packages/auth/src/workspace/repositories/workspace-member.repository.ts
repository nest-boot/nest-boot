import { EntityRepository, Repository } from "@nest-boot/database";

import { WorkspaceMember } from "../entities/workspace-member.entity.js";

@Repository(WorkspaceMember, { autoLoadEntity: false })
export class WorkspaceMemberRepository extends EntityRepository<WorkspaceMember> {}
