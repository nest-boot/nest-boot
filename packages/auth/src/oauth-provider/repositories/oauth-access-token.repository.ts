import { EntityRepository, Repository } from "@nest-boot/database";

import { OAuthAccessToken } from "../entities/oauth-access-token.entity.js";

@Repository(OAuthAccessToken, { autoLoadEntity: false })
export class OAuthAccessTokenRepository extends EntityRepository<OAuthAccessToken> {}
