import { SystemApiKey } from "../dtos/system-api-key.object.js";
import { SystemApiKeyEntity } from "../entities/system-api-key.entity.js";
import { createApiKeyConnection } from "../utils/create-api-key-connection.util.js";

export const { Connection, ConnectionArgs } = createApiKeyConnection(
  SystemApiKeyEntity,
  SystemApiKey,
);
