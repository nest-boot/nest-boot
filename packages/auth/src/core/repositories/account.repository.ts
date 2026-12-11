import { EntityRepository, Repository } from "@nest-boot/database";

import { Account } from "../entities/account.entity.js";

@Repository(Account)
export class AccountRepository extends EntityRepository<Account> {}
