import { BigIntType, type Opt } from "@mikro-orm/core";
import { Entity, Property, Unique } from "@mikro-orm/decorators/legacy";
import { mixinWorkspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { Field, ID, ObjectType } from "@nest-boot/graphql";

import { GraphQLBillingBigInt } from "../billing-big-int.constants.js";

/** Workspace 1:1 Credits wallet summary and pessimistic row-lock anchor. */
@ObjectType({
  description:
    "Workspace Credits wallet holding atomic unit balances and lifetime totals.",
})
@Entity({
  policies: [
    {
      name: "billing_wallet_no_delete",
      type: "restrictive",
      command: "delete",
      roles: ["authenticated"],
      using: "false",
    },
  ],
})
@Unique({ properties: ["workspace"] })
export class BillingWallet extends mixinWorkspace(BaseEntity) {
  @Field(() => ID, {
    description: "The wallet's unique UUIDv7 identifier.",
  })
  declare id: Opt<string>;

  @Property({ type: new BigIntType("bigint") })
  @Field(() => GraphQLBillingBigInt, {
    description:
      "Current wallet balance in atomic Credit units (synchronized transactionally with grants and ledger entries).",
  })
  creditBalance: Opt<bigint> = 0n;

  @Property({ type: new BigIntType("bigint") })
  @Field(() => GraphQLBillingBigInt, {
    description:
      "Cumulative atomic Credit units ever granted to this workspace.",
  })
  lifetimeGranted: Opt<bigint> = 0n;

  @Property({ type: new BigIntType("bigint") })
  @Field(() => GraphQLBillingBigInt, {
    description:
      "Cumulative atomic Credit units ever consumed by this workspace.",
  })
  lifetimeConsumed: Opt<bigint> = 0n;

  @Field(() => Date, {
    description: "When the wallet record was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  @Field(() => Date, {
    description: "When the wallet record was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;
}
