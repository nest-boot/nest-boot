import { ArgsType } from "@nest-boot/graphql";

import { sessionConnectionDefinition } from "../connections/session.connection-definition.js";

/** Session pagination arguments. */
@ArgsType()
export class SessionConnectionArgs
  extends sessionConnectionDefinition.ConnectionArgs {}
