import { ObjectType } from "@nest-boot/graphql";

import { accountConnectionDefinition } from "../connections/account.connection-definition.js";

/** A page of the current session user's linked accounts. */
@ObjectType({
  description:
    "A paginated connection of linked authentication accounts and pagination metadata.",
})
export class AccountConnection extends accountConnectionDefinition.Connection {}
