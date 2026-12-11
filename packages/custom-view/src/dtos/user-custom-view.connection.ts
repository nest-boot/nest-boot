import { ObjectType } from "@nest-boot/graphql";

import { userCustomViewConnectionDefinition } from "../connections/user-custom-view.connection-definition.js";
@ObjectType({
  isAbstract: true,
  description: "A cursor-paginated list of user views.",
})
export class UserCustomViewConnection
  extends userCustomViewConnectionDefinition.Connection {}
