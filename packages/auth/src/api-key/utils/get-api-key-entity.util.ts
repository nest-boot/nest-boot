import { UnauthorizedException } from "@nestjs/common";

import type { ApiKey } from "../entities/api-key.entity.js";
import { SystemApiKey } from "../entities/system-api-key.entity.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";

/**
 * Resolves the concrete class used for persistence, CASL subjects and record getters.
 * @param kind - Discriminator read from the credential.
 * @returns The mapped STI subtype.
 * @throws {UnauthorizedException} If the discriminator is missing or unknown.
 */
export function getApiKeyEntity(kind: ApiKey["kind"]) {
  switch (kind) {
    case "user":
      return UserApiKey;
    case "workspace_member":
      return WorkspaceApiKey;
    case "system_account":
      return SystemApiKey;
    default:
      throw new UnauthorizedException("Invalid API key");
  }
}
