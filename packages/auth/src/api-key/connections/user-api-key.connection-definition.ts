import { UserApiKey } from "../objects/user-api-key.object.js";
import { createApiKeyConnection } from "../utils/create-api-key-connection.util.js";

export const { Connection, ConnectionArgs } =
  createApiKeyConnection(UserApiKey);
