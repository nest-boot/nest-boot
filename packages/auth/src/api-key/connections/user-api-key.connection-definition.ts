import { UserApiKey } from "../objects/user-api-key.object.js";
import { createApiKeyConnection } from "./create-api-key-connection.js";

export const { Connection, ConnectionArgs } =
  createApiKeyConnection(UserApiKey);
