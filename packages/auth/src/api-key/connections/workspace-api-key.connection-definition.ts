import { WorkspaceApiKey } from "../dtos/workspace-api-key.object.js";
import { WorkspaceApiKeyEntity } from "../entities/workspace-api-key.entity.js";
import { createApiKeyConnection } from "../utils/create-api-key-connection.util.js";

export const { Connection, ConnectionArgs } = createApiKeyConnection(
  WorkspaceApiKeyEntity,
  WorkspaceApiKey,
  "workspace_member",
);
