import { WorkspaceFile } from "../objects/workspace-file.object.js";
import { createFileConnection } from "../utils/create-file-connection.util.js";

export const workspaceFileConnectionDefinition =
  createFileConnection(WorkspaceFile);
