import { ObjectType } from "@nest-boot/graphql";

import { systemAccountConnectionDefinition } from "../connections/system-account.connection-definition.js";

/** A page of authorized SystemAccount records. */
@ObjectType({
  isAbstract: true,
  description:
    "A paginated connection of platform system accounts and pagination metadata.",
})
export class SystemAccountConnection
  extends systemAccountConnectionDefinition.Connection {}
