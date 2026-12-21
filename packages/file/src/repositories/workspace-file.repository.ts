import { EntityRepository, Repository } from "@nest-boot/database";

import { WorkspaceFile } from "../entities/workspace-file.entity.js";

@Repository(WorkspaceFile, { autoLoadEntity: false })
export class WorkspaceFileRepository extends EntityRepository<WorkspaceFile> {}
