import { ObjectType } from "@nest-boot/graphql";

import { Connection } from "../connections/system-api-key.connection-definition.js";

/**
 * A page of visible API keys.
 */
@ObjectType({
  isAbstract: true,
  description:
    "A paginated connection of system-account API keys and pagination metadata.",
})
export class SystemApiKeyConnection extends Connection {}
