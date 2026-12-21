import { EntityRepository, Repository } from "@nest-boot/database";

import { SystemApiKey } from "../entities/system-api-key.entity.js";

@Repository(SystemApiKey, { autoLoadEntity: false })
export class SystemApiKeyRepository extends EntityRepository<SystemApiKey> {}
