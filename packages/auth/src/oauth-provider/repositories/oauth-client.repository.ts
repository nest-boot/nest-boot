import { EntityRepository, Repository } from "@nest-boot/database";

import { OAuthClient } from "../entities/oauth-client.entity.js";

@Repository(OAuthClient, { autoLoadEntity: false })
export class OAuthClientRepository extends EntityRepository<OAuthClient> {}
