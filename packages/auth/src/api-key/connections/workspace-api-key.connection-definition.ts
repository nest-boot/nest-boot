import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import { createApiKeyConnection } from "../utils/create-api-key-connection.util.js";

export const { Connection, ConnectionArgs } = createApiKeyConnection(
  WorkspaceApiKey,
  "workspace_member",
);
