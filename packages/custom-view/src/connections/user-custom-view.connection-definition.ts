import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { UserCustomView } from "../entities/user-custom-view.entity.js";

export const userCustomViewConnectionDefinition = new ConnectionBuilder(
  UserCustomView,
  { abstractEdge: true },
).build();
