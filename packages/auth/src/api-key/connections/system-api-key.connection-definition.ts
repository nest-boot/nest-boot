import { SystemApiKey } from "../objects/system-api-key.object.js";
import { createApiKeyConnection } from "./create-api-key-connection.js";

export const { Connection, ConnectionArgs } =
  createApiKeyConnection(SystemApiKey);
