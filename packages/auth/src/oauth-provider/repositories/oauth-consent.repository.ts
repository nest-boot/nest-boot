import { EntityRepository, Repository } from "@nest-boot/database";

import { OAuthConsent } from "../entities/oauth-consent.entity.js";

@Repository(OAuthConsent, { autoLoadEntity: false })
export class OAuthConsentRepository extends EntityRepository<OAuthConsent> {}
