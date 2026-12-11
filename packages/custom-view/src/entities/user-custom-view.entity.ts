import { Entity, Index } from "@mikro-orm/decorators/legacy";
import { mixinUser } from "@nest-boot/auth";
import { ObjectType } from "@nest-boot/graphql";

import { CustomView } from "../interfaces/custom-view.interface.js";
import { BaseCustomView } from "./base-custom-view.entity.js";

@ObjectType({
  isAbstract: true,
  implements: () => [CustomView],
  description: "A private list configuration belonging to a user account.",
})
@Entity()
@Index({ properties: ["user", "resourceType", "id"] })
export class UserCustomView extends mixinUser(BaseCustomView) {}
