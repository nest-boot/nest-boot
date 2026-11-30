import { ObjectType } from "@nest-boot/graphql";

import { userConnectionDefinition } from "../connections/user.connection-definition.js";

/** A page of visible users. */
@ObjectType()
export class UserConnection extends userConnectionDefinition.Connection {}
