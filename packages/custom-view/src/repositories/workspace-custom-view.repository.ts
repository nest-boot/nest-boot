import { EntityRepository, Repository } from "@nest-boot/database";

import { WorkspaceCustomView } from "../entities/workspace-custom-view.entity.js";

@Repository(WorkspaceCustomView)
export class WorkspaceCustomViewRepository extends EntityRepository<WorkspaceCustomView> {}
