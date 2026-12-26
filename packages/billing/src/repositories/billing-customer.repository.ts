import { EntityRepository, Repository } from "@nest-boot/database";

import { BillingCustomer } from "../entities/billing-customer.entity.js";

/** Persistence repository for `BillingCustomer` entities. */
@Repository(BillingCustomer)
export class BillingCustomerRepository extends EntityRepository<BillingCustomer> {}
