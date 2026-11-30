import { ArgsType } from "@nest-boot/graphql";

import { accountConnectionDefinition } from "../connections/account.connection-definition.js";

/** Account pagination arguments. */
@ArgsType()
export class AccountConnectionArgs
  extends accountConnectionDefinition.ConnectionArgs {}
