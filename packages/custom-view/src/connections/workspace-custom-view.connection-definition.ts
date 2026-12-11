import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { WorkspaceCustomView } from "../entities/workspace-custom-view.entity.js";

export const workspaceCustomViewConnectionDefinition = new ConnectionBuilder(
  WorkspaceCustomView,
  { abstractEdge: true },
).build();
