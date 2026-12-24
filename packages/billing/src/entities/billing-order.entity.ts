import { BigIntType, Collection, type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  OneToMany,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { mixinWorkspace, WorkspaceMember } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

import { GraphQLBillingBigInt } from "../billing-big-int.constants.js";
import { BillingOrderStatus } from "../enums/billing-order-status.enum.js";
import { BillingOrderType } from "../enums/billing-order-type.enum.js";
import type { BillingCreditGrant } from "./billing-credit-grant.entity.js";
import type { BillingCreditTransaction } from "./billing-credit-transaction.entity.js";

/** Workspace checkout intent and completed payment record for subscriptions or top-up packs. */
@ObjectType({
  description:
    "A workspace checkout order tracking a subscription initiation or prepaid Credits top-up purchase.",
})
@Entity()
@Unique({
  properties: ["driver", "externalSessionId"],
  where: { externalSessionId: { $ne: null } },
})
@Unique({
  properties: ["driver", "externalPaymentId"],
  where: { externalPaymentId: { $ne: null } },
})
@Index({ properties: ["workspace", "createdAt"] })
export class BillingOrder extends mixinWorkspace(BaseEntity) {
  @Field(() => ID, {
    description: "The order's unique UUIDv7 identifier.",
  })
  declare id: Opt<string>;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: "set null",
  })
  @HideField()
  createdBy: Ref<WorkspaceMember> | null = null;

  @Property({ type: t.text })
  @Field(() => String, {
    description:
      "Payment driver handling this order (such as `stripe` or `waffo-pancake`).",
  })
  driver!: string;

  @Enum(() => BillingOrderType)
  @Field(() => BillingOrderType, {
    description:
      "Whether this order initiates a subscription or a Credits top-up.",
  })
  type!: BillingOrderType;

  @Property({ type: t.text })
  @Field(() => String, {
    description:
      "Catalog key of the purchased subscription plan or prepaid top-up pack.",
  })
  itemKey!: string;

  @Enum({
    items: () => BillingOrderStatus,
    default: BillingOrderStatus.PENDING,
  })
  @Field(() => BillingOrderStatus, {
    description: "Current payment and fulfillment status of the order.",
  })
  status: Opt<BillingOrderStatus> = BillingOrderStatus.PENDING;

  @Property({ type: t.text, nullable: true })
  @Field(() => String, {
    nullable: true,
    description:
      "Uppercase ISO 4217 currency code of the payment, or null before checkout settles.",
  })
  currency: string | null = null;

  @Property({ type: new BigIntType("bigint"), nullable: true })
  @Field(() => GraphQLBillingBigInt, {
    nullable: true,
    description:
      "Paid total in minor currency units (for example cents), or null before payment settles.",
  })
  amount: bigint | null = null;

  @Property({ type: new BigIntType("bigint"), nullable: true })
  @Field(() => GraphQLBillingBigInt, {
    nullable: true,
    description:
      "Tax portion in minor currency units reported by the provider, or null if unreported.",
  })
  taxAmount: bigint | null = null;

  @Property({ type: t.text, nullable: true })
  @Field(() => ID, {
    nullable: true,
    description: "Remote checkout session identifier, or null if unset.",
  })
  externalSessionId: string | null = null;

  @Property({ type: t.text, nullable: true })
  @Field(() => ID, {
    nullable: true,
    description: "Remote payment or order identifier, or null before payment.",
  })
  externalPaymentId: string | null = null;

  @Property({ type: t.text, nullable: true })
  @Field(() => String, {
    nullable: true,
    description: "Hosted invoice or receipt URL, or null if unavailable.",
  })
  invoiceUrl: string | null = null;

  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description: "UTC timestamp when payment completed, or null while unpaid.",
  })
  paidAt: Date | null = null;

  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "UTC timestamp when the payment was refunded, or null if not refunded.",
  })
  refundedAt: Date | null = null;

  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  @HideField()
  providerMetadata: Opt<Record<string, unknown>> = {};

  @Field(() => Date, {
    description: "When the order record was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  @Field(() => Date, {
    description: "When the order record was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;

  /** Credit grant buckets issued by this order. */
  @OneToMany<BillingCreditGrant, BillingOrder>({
    type: "BillingCreditGrant",
    mappedBy: "order",
    hidden: true,
  })
  @HideField()
  creditGrants: Collection<BillingCreditGrant> =
    new Collection<BillingCreditGrant>(this);

  /** Immutable credit ledger transactions linked to this order. */
  @OneToMany<BillingCreditTransaction, BillingOrder>({
    type: "BillingCreditTransaction",
    mappedBy: "order",
    hidden: true,
  })
  @HideField()
  creditTransactions: Collection<BillingCreditTransaction> =
    new Collection<BillingCreditTransaction>(this);
}
