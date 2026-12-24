import { EntityRepository, Repository } from "@nest-boot/database";

import { BillingCreditTransaction } from "../entities/billing-credit-transaction.entity.js";

/** Persistence repository for `BillingCreditTransaction` entities. */
@Repository(BillingCreditTransaction)
export class BillingCreditTransactionRepository extends EntityRepository<BillingCreditTransaction> {}
