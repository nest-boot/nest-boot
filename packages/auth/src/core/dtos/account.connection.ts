import { ObjectType } from "@nest-boot/graphql";

import { accountConnectionDefinition } from "../connections/account.connection-definition.js";

/** A page of the current session user's linked accounts. */
@ObjectType()
export class AccountConnection extends accountConnectionDefinition.Connection {}
