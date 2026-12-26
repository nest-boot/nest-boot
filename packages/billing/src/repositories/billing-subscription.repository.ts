import { EntityRepository, Repository } from "@nest-boot/database";

import { BillingSubscription } from "../entities/billing-subscription.entity.js";

/** Persistence repository for `BillingSubscription` entities. */
@Repository(BillingSubscription)
export class BillingSubscriptionRepository extends EntityRepository<BillingSubscription> {}
