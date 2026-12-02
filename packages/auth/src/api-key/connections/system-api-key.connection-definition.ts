import { SystemApiKey } from "../objects/system-api-key.object.js";
import { createApiKeyConnection } from "../utils/create-api-key-connection.util.js";

export const { Connection, ConnectionArgs } =
  createApiKeyConnection(SystemApiKey);
