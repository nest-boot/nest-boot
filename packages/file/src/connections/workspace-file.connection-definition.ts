import { WorkspaceFile } from "../entities/workspace-file.entity.js";
import { createFileConnection } from "../utils/create-file-connection.util.js";

export const workspaceFileConnectionDefinition =
  createFileConnection(WorkspaceFile);
