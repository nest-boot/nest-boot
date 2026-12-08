import { ObjectType } from "@nest-boot/graphql";

import { Connection } from "../connections/user-api-key.connection-definition.js";

/**
 * A page of visible API keys.
 */
@ObjectType({
  isAbstract: true,
  description:
    "A paginated connection of user-owned API keys and pagination metadata.",
})
export class UserApiKeyConnection extends Connection {}
