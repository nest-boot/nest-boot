import { EntityRepository, Repository } from "@nest-boot/database";

import { UserApiKey } from "../entities/user-api-key.entity.js";

@Repository(UserApiKey, { autoLoadEntity: false })
export class UserApiKeyRepository extends EntityRepository<UserApiKey> {}
