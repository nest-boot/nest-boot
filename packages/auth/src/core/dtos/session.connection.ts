import { ObjectType } from "@nest-boot/graphql";

import { sessionConnectionDefinition } from "../connections/session.connection-definition.js";

/** A page of visible active sessions. */
@ObjectType()
export class SessionConnection extends sessionConnectionDefinition.Connection {}
