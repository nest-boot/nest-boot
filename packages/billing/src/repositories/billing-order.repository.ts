import { EntityRepository, Repository } from "@nest-boot/database";

import { BillingOrder } from "../entities/billing-order.entity.js";

/** Persistence repository for `BillingOrder` entities. */
@Repository(BillingOrder)
export class BillingOrderRepository extends EntityRepository<BillingOrder> {}
