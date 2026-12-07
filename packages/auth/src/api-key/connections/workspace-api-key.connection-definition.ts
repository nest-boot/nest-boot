import { WorkspaceApiKey } from "../dtos/workspace-api-key.object.js";
import { createApiKeyConnection } from "../utils/create-api-key-connection.util.js";

export const { Connection, ConnectionArgs } = createApiKeyConnection(
  WorkspaceApiKey,
  "workspace_member",
);
