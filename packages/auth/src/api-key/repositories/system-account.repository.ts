import { EntityRepository, Repository } from "@nest-boot/database";

import { SystemAccount } from "../entities/system-account.entity.js";

@Repository(SystemAccount, { autoLoadEntity: false })
export class SystemAccountRepository extends EntityRepository<SystemAccount> {}
