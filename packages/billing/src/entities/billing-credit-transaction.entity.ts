import { BigIntType, type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import {
  mixinWorkspace,
  WorkspaceManyToOne,
  WorkspaceMember,
} from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";

import { GraphQLBillingBigInt } from "../billing-big-int.constants.js";
import { BillingCreditTransactionType } from "../enums/billing-credit-transaction-type.enum.js";
import { BillingCreditGrant } from "./billing-credit-grant.entity.js";
import { BillingOrder } from "./billing-order.entity.js";
import { BillingSubscription } from "./billing-subscription.entity.js";

/** Append-only immutable Credits ledger entry for auditing, usage history, and reconciliation. */
@ObjectType({
  description:
    "An immutable Credits transaction entry recording a grant, deduction, expiration, refund, or adjustment.",
})
@Entity({
  policies: [
    {
      name: "billing_credit_tx_no_update",
      type: "restrictive",
      command: "update",
      roles: ["authenticated"],
      using: "false",
      check: "false",
    },
    {
      name: "billing_credit_tx_no_delete",
      type: "restrictive",
      command: "delete",
      roles: ["authenticated"],
      using: "false",
    },
  ],
})
@Unique({
  properties: ["workspace", "idempotencyKey"],
  where: { idempotencyKey: { $ne: null } },
})
@Index({ properties: ["workspace", "createdAt"] })
export class BillingCreditTransaction extends mixinWorkspace(BaseEntity) {
  @Field(() => ID, {
    description: "The credit transaction's unique UUIDv7 identifier.",
  })
  declare id: Opt<string>;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    nullable: true,
    deleteRule: "set null",
  })
  @HideField()
  actor: Ref<WorkspaceMember> | null = null;

  @Enum(() => BillingCreditTransactionType)
  @Field(() => BillingCreditTransactionType, {
    description: "Classification of this Credits ledger movement.",
  })
  type!: BillingCreditTransactionType;

  @Property({ type: new BigIntType("bigint") })
  @Field(() => GraphQLBillingBigInt, {
    description:
      "Signed atomic Credit change (positive for additions, negative for deductions/expirations/refunds).",
  })
  delta!: bigint;

  @Property({ type: new BigIntType("bigint") })
  @Field(() => GraphQLBillingBigInt, {
    description:
      "Workspace wallet balance in atomic Credit units immediately after this entry was applied.",
  })
  balanceAfter!: bigint;

  @WorkspaceManyToOne(() => BillingCreditGrant, {
    nullable: true,
  })
  @HideField()
  grant: Ref<BillingCreditGrant> | null = null;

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

  @Property({ type: t.text, nullable: true })
  @HideField()
  idempotencyKey: string | null = null;

  @Property({ type: t.text, nullable: true })
  @Field(() => String, {
    nullable: true,
    description:
      "Human-readable summary of the credit movement, or null if unset.",
  })
  description: string | null = null;

  @Property({ type: t.json, defaultRaw: "'{}'::jsonb" })
  @Field(() => GraphQLJSONObject, {
    description:
      "Structured transaction metadata (including per-grant FEFO `allocations` on multi-bucket consumption).",
  })
  metadata: Opt<Record<string, unknown>> = {};

  @Field(() => Date, {
    description: "When the transaction entry was recorded, in UTC.",
  })
  declare createdAt: Opt<Date>;

  @Field(() => Date, {
    description: "When the transaction entry was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;
}
