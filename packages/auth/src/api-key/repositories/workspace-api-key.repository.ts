import { EntityRepository, Repository } from "@nest-boot/database";

import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";

@Repository(WorkspaceApiKey, { autoLoadEntity: false })
export class WorkspaceApiKeyRepository extends EntityRepository<WorkspaceApiKey> {}
