import { ArgsType } from "@nest-boot/graphql";

import { userFileConnectionDefinition } from "../connections/user-file.connection-definition.js";

@ArgsType()
export class ReferencedUserFileConnectionArgs
  extends userFileConnectionDefinition.ConnectionArgs {}
