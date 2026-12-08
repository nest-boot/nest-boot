import { ObjectType } from "@nest-boot/graphql";

import { userConnectionDefinition } from "../connections/user.connection-definition.js";

/** A page of visible users. */
@ObjectType({
  description:
    "A paginated connection of platform user accounts and pagination metadata.",
})
export class UserConnection extends userConnectionDefinition.Connection {}
