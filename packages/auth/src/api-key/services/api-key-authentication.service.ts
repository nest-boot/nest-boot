import { EntityManager, Reference } from "@mikro-orm/core";
import { Injectable, UnauthorizedException } from "@nestjs/common";

import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { UserRepository } from "../../core/repositories/user.repository.js";
import { isUserBanned } from "../../core/utils/is-user-banned.util.js";
import { resolveAuthFeatures } from "../../core/utils/resolve-auth-features.util.js";
import { WorkspaceMemberRepository } from "../../workspace/repositories/workspace-member.repository.js";
import { SystemApiKeyEntity } from "../entities/system-api-key.entity.js";
import { UserApiKeyEntity } from "../entities/user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../entities/workspace-api-key.entity.js";
import { ApiKeyRepository } from "../repositories/api-key.repository.js";
import { SystemAccountRepository } from "../repositories/system-account.repository.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import type { ApiKeyValidation } from "../types/api-key-validation.type.js";
import { hashApiKey } from "../utils/hash-api-key.util.js";

/**
 * Authenticates all three credential kinds; management stays in their domain services.
 * @internal
 */
@Injectable()
export class ApiKeyAuthenticationService {
  constructor(
    private readonly apiKeyRepository: ApiKeyRepository,
    private readonly systemAccountRepository: SystemAccountRepository,
    private readonly userRepository: UserRepository,
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
    private readonly em: EntityManager,
    private readonly options: AuthModuleOptions,
  ) {}

  /**
   * Validates the credential and its owner, then records the authentication time.
   * @param plaintext - Unhashed API key presented by the caller.
   * @returns Validated credential and its owning identity.
   * @throws {UnauthorizedException} When the credential or its owner is invalid.
   */
  async validate(plaintext: string): Promise<ApiKeyValidation> {
    if (!plaintext) {
      throw new UnauthorizedException("Missing API key");
    }
    const features = resolveAuthFeatures(this.options.features);
    if (!features.apiKey) {
      throw new UnauthorizedException("API keys are disabled");
    }
    return await runAuthQuery(this.em, async () => {
      const kinds: ("user" | "workspace_member" | "system_account")[] = [
        ...(features.userApiKey ? ["user" as const] : []),
        ...(features.workspaceApiKey ? ["workspace_member" as const] : []),
        ...(features.systemApiKey ? ["system_account" as const] : []),
      ];
      const key = hashApiKey(plaintext);
      const apiKey = await this.apiKeyRepository.findOne(
        {
          key,
          kind: { $in: kinds },
        },
        { refresh: true, exclude: ["key"] },
      );
      if (!apiKey || !kinds.includes(apiKey.kind)) {
        throw new UnauthorizedException("Invalid API key");
      }
      if (apiKey.revokedAt) {
        throw new UnauthorizedException("API key is revoked");
      }
      if (apiKey.expiresAt && apiKey.expiresAt <= new Date()) {
        throw new UnauthorizedException("API key has expired");
      }
      const identity = await this.validateIdentity(apiKey);
      const now = new Date();
      const updated = await this.apiKeyRepository.nativeUpdate(
        {
          id: apiKey.id,
          revokedAt: null,
          $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
        },
        { lastUsedAt: now },
      );
      if (!updated) {
        throw new UnauthorizedException("Invalid API key");
      }
      return identity;
    });
  }

  private async validateIdentity(
    apiKey: ApiKeyRecord,
  ): Promise<ApiKeyValidation> {
    // Reload live status flags even when an identity is already cached.
    if (apiKey instanceof SystemApiKeyEntity && apiKey.systemAccount?.id) {
      const systemAccount = await this.systemAccountRepository.findOne(
        apiKey.systemAccount.id,
        { refresh: true },
      );
      if (!systemAccount?.enabled) {
        throw new UnauthorizedException("Invalid API key");
      }
      return { apiKey, systemAccount };
    }
    if (apiKey instanceof UserApiKeyEntity && apiKey.user?.id) {
      const user = await this.userRepository.findOne(apiKey.user.id, {
        refresh: true,
      });
      if (!user || isUserBanned(user)) {
        throw new UnauthorizedException("Invalid API key");
      }
      return { apiKey, user };
    }
    if (!(apiKey instanceof WorkspaceApiKeyEntity) || !apiKey.member?.id) {
      throw new UnauthorizedException("Invalid API key");
    }
    const member = await this.workspaceMemberRepository.findOne(
      apiKey.member.id,
      {
        refresh: true,
        populate: ["workspace", "user"],
      },
    );
    if (!member) {
      throw new UnauthorizedException("Invalid API key");
    }
    const user = member.user ? Reference.unwrapReference(member.user) : null;
    if (
      member.status !== "ACTIVE" ||
      !member.workspace ||
      (member.type === "USER" && !user) ||
      (member.type === "SERVICE_ACCOUNT" && user) ||
      (user && isUserBanned(user))
    ) {
      throw new UnauthorizedException("Invalid API key");
    }
    const workspace = Reference.unwrapReference(member.workspace);
    return {
      apiKey,
      workspace,
      member,
      user,
    };
  }
}
