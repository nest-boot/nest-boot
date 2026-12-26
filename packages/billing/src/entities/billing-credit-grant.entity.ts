import { BigIntType, Collection, type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Enum,
  Index,
  OneToMany,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { mixinWorkspace, WorkspaceManyToOne } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { Field, HideField, ID, Int, ObjectType } from "@nest-boot/graphql";

import { BILLING_GRANT_PRIORITY } from "../billing.constants.js";
import { GraphQLBillingBigInt } from "../billing-big-int.constants.js";
import { BillingCreditGrantSource } from "../enums/billing-credit-grant-source.enum.js";
import { BillingCreditGrantStatus } from "../enums/billing-credit-grant-status.enum.js";
import type { BillingCreditTransaction } from "./billing-credit-transaction.entity.js";
import { BillingOrder } from "./billing-order.entity.js";
import { BillingSubscription } from "./billing-subscription.entity.js";

/** Individual Credits grant bucket carrying deduction priority, remaining balance, and expiration. */
@ObjectType({
  description:
    "A workspace Credits grant bucket with independent expiration and consumption priority.",
})
@Entity()
@Unique({ properties: ["idempotencyKey"] })
@Index({
  properties: ["workspace", "status", "priority", "expiresAt", "createdAt"],
})
@Index({
  properties: ["expiresAt"],
  where: {
    status: BillingCreditGrantStatus.ACTIVE,
    expiresAt: { $ne: null },
  },
})
export class BillingCreditGrant extends mixinWorkspace(BaseEntity) {
  @Field(() => ID, {
    description: "The credit grant's unique UUIDv7 identifier.",
  })
  declare id: Opt<string>;

  @Enum(() => BillingCreditGrantSource)
  @Field(() => BillingCreditGrantSource, {
    description: "Origin category that issued this Credits bucket.",
  })
  source!: BillingCreditGrantSource;

  @Enum({
    items: () => BillingCreditGrantStatus,
    default: BillingCreditGrantStatus.ACTIVE,
  })
  @Field(() => BillingCreditGrantStatus, {
    description: "Current consumption or expiration status of the grant.",
  })
  status: Opt<BillingCreditGrantStatus> = BillingCreditGrantStatus.ACTIVE;

  @Property({ type: t.integer })
  @Field(() => Int, {
    description:
      "Deduction priority order (lower numbers are consumed before higher numbers).",
  })
  priority: Opt<number> = BILLING_GRANT_PRIORITY.TOP_UP;

  @Property({
    type: new BigIntType("bigint"),
    check: (cols) => `${cols.initialAmount} > 0`,
  })
  @Field(() => GraphQLBillingBigInt, {
    description: "Initial atomic Credit units granted in this bucket.",
  })
  initialAmount!: bigint;

  @Property({
    type: new BigIntType("bigint"),
    check: (cols) =>
      `${cols.remainingAmount} >= 0 and ${cols.remainingAmount} <= ${cols.initialAmount}`,
  })
  @Field(() => GraphQLBillingBigInt, {
    description:
      "Remaining unconsumed atomic Credit units currently available in this bucket.",
  })
  remainingAmount!: bigint;

  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "UTC timestamp when remaining Credits in this bucket expire, or null if non-expiring.",
  })
  expiresAt: Date | null = null;

  @WorkspaceManyToOne(() => BillingOrder, {
    nullable: true,
  })
  @HideField()
  order: Ref<BillingOrder> | null = null;

  @WorkspaceManyToOne(() => BillingSubscription, {
    nullable: true,
  })
  @HideField()
  subscription: Ref<BillingSubscription> | null = null;

  @Property({ type: t.text })
  @HideField()
  idempotencyKey!: string;

  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  @HideField()
  metadata: Opt<Record<string, unknown>> = {};

  @Field(() => Date, {
    description: "When the credit grant was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  @Field(() => Date, {
    description: "When the credit grant was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;

  /** Immutable credit ledger transactions directly referencing this grant bucket. */
  @OneToMany<BillingCreditTransaction, BillingCreditGrant>({
    type: "BillingCreditTransaction",
    mappedBy: "grant",
    hidden: true,
  })
  @HideField()
  creditTransactions: Collection<BillingCreditTransaction> =
    new Collection<BillingCreditTransaction>(this);
}
