import { UserApiKey } from "../entities/user-api-key.entity.js";
import { createApiKeyConnection } from "../utils/create-api-key-connection.util.js";

export const { Connection, ConnectionArgs, BulkArgs } =
  createApiKeyConnection(UserApiKey);
