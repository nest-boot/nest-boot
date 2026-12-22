import { type Opt, type Ref } from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";
import { Field, HideField, ObjectType } from "@nest-boot/graphql";

import { Permission } from "../../common/enums/permission.enum.js";
import { User } from "../../core/entities/user.entity.js";
import { ApiKey } from "./api-key.entity.js";

const kind = "user";

/** Credential owned by a User. */
@ObjectType({
  isAbstract: true,
  description:
    "Public metadata for a personal API key owned by a `User` account, with secret key material omitted.",
})
@Entity({ discriminatorValue: kind })
export class UserApiKey extends ApiKey {
  override readonly kind = kind;

  @ManyToOne(() => User, {
    ref: true,
    hidden: true,
    index: true,
    deleteRule: "cascade",
  })
  @HideField()
  declare user: Ref<User>;

  /** Operations allowed by this credential. */
  @Field(() => [Permission], {
    description:
      "Scoped permissions granted to this personal API key (an empty list inherits the owner's allowed permissions).",
  })
  declare permissions: Opt<string[]>;
}
