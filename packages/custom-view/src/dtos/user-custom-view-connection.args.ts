import { ArgsType } from "@nest-boot/graphql";

import { userCustomViewConnectionDefinition } from "../connections/user-custom-view.connection-definition.js";
@ArgsType()
export class UserCustomViewConnectionArgs
  extends userCustomViewConnectionDefinition.ConnectionArgs {}
