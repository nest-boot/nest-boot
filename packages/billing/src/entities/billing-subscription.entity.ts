import { Collection, type Opt, t } from "@mikro-orm/core";
import {
  Entity,
  Enum,
  Index,
  OneToMany,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { mixinWorkspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

import { BillingSubscriptionStatus } from "../enums/billing-subscription-status.enum.js";
import type { BillingCreditGrant } from "./billing-credit-grant.entity.js";
import type { BillingCreditTransaction } from "./billing-credit-transaction.entity.js";

/** Read-model projection of a provider-managed recurring subscription for a workspace. */
@ObjectType({
  description:
    "Synchronized local projection of a provider-managed workspace subscription.",
})
@Entity()
@Unique({ properties: ["driver", "externalSubscriptionId"] })
@Index({ properties: ["workspace", "status"] })
@Index({ properties: ["workspace", "name"] })
export class BillingSubscription extends mixinWorkspace(BaseEntity) {
  @Field(() => ID, {
    description: "The subscription record's unique UUIDv7 identifier.",
  })
  declare id: Opt<string>;

  @Property({ type: t.text })
  @Field(() => String, {
    description:
      "Payment driver managing this subscription (such as `stripe` or `waffo-pancake`).",
  })
  driver!: string;

  @Property({ type: t.text })
  @Field(() => String, {
    description:
      "Logical subscription slot name within the workspace (defaults to `default`).",
  })
  name: Opt<string> = "default";

  @Property({ type: t.text })
  @Field(() => String, {
    description: "Catalog plan key currently active on this subscription.",
  })
  planKey!: string;

  @Property({ type: t.text })
  @Field(() => ID, {
    description: "Remote subscription identifier on the payment provider.",
  })
  externalSubscriptionId!: string;

  @Property({ type: t.text, nullable: true })
  @Field(() => ID, {
    nullable: true,
    description:
      "Remote price or product identifier on the payment provider, or null if unreported.",
  })
  externalProductId: string | null = null;

  @Enum(() => BillingSubscriptionStatus)
  @Field(() => BillingSubscriptionStatus, {
    description: "Normalized lifecycle status of the subscription.",
  })
  status!: BillingSubscriptionStatus;

  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "Start of the current billing period in UTC, or null if unreported.",
  })
  currentPeriodStart: Date | null = null;

  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "End of the current billing period in UTC, or null if unreported.",
  })
  currentPeriodEnd: Date | null = null;

  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "UTC timestamp when an active trial ends, or null if not trialing.",
  })
  trialEndsAt: Date | null = null;

  @Property({ type: t.boolean })
  @Field(() => Boolean, {
    description:
      "Whether the subscription is scheduled to cancel at the end of the current billing period.",
  })
  cancelAtPeriodEnd: Opt<boolean> = false;

  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "UTC timestamp when cancellation was requested or finalized, or null if active.",
  })
  canceledAt: Date | null = null;

  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "UTC timestamp when the subscription permanently ended, or null while ongoing.",
  })
  endedAt: Date | null = null;

  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description: "UTC timestamp of the last synchronization from the provider.",
  })
  lastSyncedAt: Date | null = null;

  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  @HideField()
  providerMetadata: Opt<Record<string, unknown>> = {};

  @Field(() => Date, {
    description: "When the subscription record was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  @Field(() => Date, {
    description: "When the subscription record was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;

  /** Recurring cycle Credit grant buckets issued by this subscription. */
  @OneToMany<BillingCreditGrant, BillingSubscription>({
    type: "BillingCreditGrant",
    mappedBy: "subscription",
    hidden: true,
  })
  @HideField()
  creditGrants: Collection<BillingCreditGrant> =
    new Collection<BillingCreditGrant>(this);

  /** Immutable credit ledger transactions linked to this subscription. */
  @OneToMany<BillingCreditTransaction, BillingSubscription>({
    type: "BillingCreditTransaction",
    mappedBy: "subscription",
    hidden: true,
  })
  @HideField()
  creditTransactions: Collection<BillingCreditTransaction> =
    new Collection<BillingCreditTransaction>(this);
}
