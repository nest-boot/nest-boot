import { ObjectType } from "@nest-boot/graphql";

import { systemAccountConnectionDefinition } from "../connections/system-account.connection-definition.js";

/** A page of authorized SystemAccount records. */
@ObjectType({ isAbstract: true })
export class SystemAccountConnection
  extends systemAccountConnectionDefinition.Connection {}
