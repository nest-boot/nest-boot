import { ObjectType } from "@nest-boot/graphql";

import { userFileConnectionDefinition } from "../connections/user-file.connection-definition.js";

@ObjectType({
  isAbstract: true,
  description:
    "A paginated connection of user-owned files and pagination metadata.",
})
export class UserFileConnection
  extends userFileConnectionDefinition.Connection {}
