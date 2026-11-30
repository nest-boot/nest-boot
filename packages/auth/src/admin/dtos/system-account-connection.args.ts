import { ArgsType } from "@nest-boot/graphql";

import { systemAccountConnectionDefinition } from "../connections/system-account.connection-definition.js";

/** Pagination arguments for SystemAccount. */
@ArgsType()
export class SystemAccountConnectionArgs
  extends systemAccountConnectionDefinition.ConnectionArgs {}
