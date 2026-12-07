import { ObjectType } from "@nest-boot/graphql";

import { userFileConnectionDefinition } from "../connections/user-file.connection-definition.js";

@ObjectType({ isAbstract: true })
export class UserFileConnection
  extends userFileConnectionDefinition.Connection {}
