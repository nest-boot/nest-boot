import { ObjectType } from "@nest-boot/graphql";

import { Connection } from "../connections/workspace-api-key.connection-definition.js";

/**
 * A page of visible API keys.
 */
@ObjectType({
  isAbstract: true,
  description:
    "A paginated connection of workspace API keys and pagination metadata.",
})
export class WorkspaceApiKeyConnection extends Connection {}
