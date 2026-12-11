import { EntityRepository, Repository } from "@nest-boot/database";

import { Workspace } from "../entities/workspace.entity.js";

@Repository(Workspace, { autoLoadEntity: false })
export class WorkspaceRepository extends EntityRepository<Workspace> {}
