import { ObjectType } from "@nest-boot/graphql";

import { sessionConnectionDefinition } from "../connections/session.connection-definition.js";

/** A page of visible active sessions. */
@ObjectType({
  description:
    "A paginated connection of active user sessions and pagination metadata.",
})
export class SessionConnection extends sessionConnectionDefinition.Connection {}
