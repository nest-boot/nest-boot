import { UserApiKey } from "../dtos/user-api-key.object.js";
import { UserApiKeyEntity } from "../entities/user-api-key.entity.js";
import { createApiKeyConnection } from "../utils/create-api-key-connection.util.js";

export const { Connection, ConnectionArgs } = createApiKeyConnection(
  UserApiKeyEntity,
  UserApiKey,
);
