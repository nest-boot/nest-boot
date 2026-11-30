import { ArgsType } from "@nest-boot/graphql";

import { userConnectionDefinition } from "../connections/user.connection-definition.js";

/** User pagination arguments. */
@ArgsType()
export class UserConnectionArgs
  extends userConnectionDefinition.ConnectionArgs {}
