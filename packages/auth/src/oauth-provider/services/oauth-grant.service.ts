import { EntityManager } from "@mikro-orm/core";
import { Inject, Injectable } from "@nestjs/common";
import { APIError } from "better-auth/api";
import { z } from "zod";

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { intersectPermissions } from "../../common/utils/intersect-permissions.util.js";
import { resolveWorkspaceMemberPermissions } from "../../common/utils/resolve-workspace-member-permissions.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import type { AuthContextPatch } from "../../core/interfaces/auth-context-patch.interface.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { isUserBanned } from "../../core/utils/is-user-banned.util.js";
import { WorkspaceMemberRepository } from "../../workspace/repositories/workspace-member.repository.js";
import {
  consentWorkspace,
  OAUTH_OFFLINE_ACCESS,
} from "../constants/oauth-provider.constants.js";
import type { OAuthAccessToken } from "../entities/oauth-access-token.entity.js";
import type { OAuthResourceOptions } from "../interfaces/oauth-resource-options.interface.js";
import { OAuthAccessTokenRepository } from "../repositories/oauth-access-token.repository.js";
import { OAuthConsentRepository } from "../repositories/oauth-consent.repository.js";
import type { ResolvedOAuthProviderOptions } from "../types/resolved-oauth-provider-options.type.js";
import { hasOAuthProvider } from "../utils/has-oauth-provider.util.js";
import { oauthResourcePermissions } from "../utils/oauth-resource-permissions.util.js";

/** Validates live workspace grants independently of the browser's workspace cookie. */
@Injectable()
export class OAuthGrantService {
  constructor(
    private readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN) private readonly options: AuthModuleOptions,
    @Inject(WorkspaceMemberRepository)
    private readonly workspaceMemberRepository: WorkspaceMemberRepository | null,
    @Inject(OAuthAccessTokenRepository)
    private readonly oAuthAccessTokenRepository: OAuthAccessTokenRepository | null,
    @Inject(OAuthConsentRepository)
    private readonly oAuthConsentRepository: OAuthConsentRepository | null,
  ) {}

  /**
   * Binds a grant to an active human membership for consent, issuance and refresh.
   * @param userId - Authenticated account identifier.
   * @param scopes - Requested delegated permissions.
   * @param grant - Verified client and membership reference for token issuance.
   * @param grant.memberId - Stored membership reference.
   * @param grant.resource - Audience of the token being issued.
   * @param grant.clientId - Verified OAuth client identifier.
   * @param grant.refresh - Whether the client is rotating an offline credential.
   * @returns The stable membership reference.
   */
  async authorize(
    userId: string | undefined,
    scopes: readonly string[],
    grant?: {
      resource: string;
      memberId: string;
      clientId: string;
      refresh: boolean;
    },
  ) {
    const target = grant?.memberId ?? consentWorkspace.getStore();
    if (typeof userId !== "string" || typeof target !== "string") {
      throw new APIError("FORBIDDEN", {
        message: "Workspace membership required",
      });
    }
    return await runAuthQuery(this.em, async () => {
      const identity = await this.findActiveMember(
        userId,
        grant ? { id: target } : { workspace: target },
      );
      const permissions = identity
        ? resolveWorkspaceMemberPermissions(this.options, identity.member)
        : [];
      const requested = scopes.filter(
        (scope) => scope !== OAUTH_OFFLINE_ACCESS,
      );
      const allowed =
        this.options.features?.oauthProvider?.allowedPermissions ?? [];
      if (
        !identity ||
        !requested.length ||
        !requested.every(
          (scope) => allowed.includes(scope) && permissions.includes(scope),
        )
      ) {
        throw new APIError("FORBIDDEN", {
          message: "Workspace permission unavailable",
        });
      }
      if (grant) {
        const consent = await this.findConsent(
          userId,
          grant.clientId,
          identity.member.id,
          grant.resource,
        );
        if (
          !consent ||
          (grant.refresh && !consent.scopes.includes(OAUTH_OFFLINE_ACCESS)) ||
          !scopes.every((scope) => consent.scopes.includes(scope))
        ) {
          throw new APIError("BAD_REQUEST", {
            error: "invalid_grant",
            error_description: "Workspace consent is no longer valid",
          });
        }
      }
      return identity.member.id;
    });
  }

  private get provider(): ResolvedOAuthProviderOptions | undefined {
    return hasOAuthProvider(this.options)
      ? this.options.oauthProvider
      : undefined;
  }

  /**
   * Checks both initial issuance and refresh rotation before persisting secrets.
   * @param model - Better Auth model name.
   * @param data - Provider-verified token fields.
   */
  async validateIssuance(model: string, data: unknown): Promise<void> {
    if (model !== "oauthAccessToken" && model !== "oauthRefreshToken") {
      return;
    }
    const parsed = z
      .object({
        userId: z.string(),
        clientId: z.string(),
        referenceId: z.string(),
        resources: z.tuple([z.string()]),
        scopes: z.array(z.string()),
      })
      .safeParse(data);
    if (
      !parsed.success ||
      !this.provider?.resources.some(
        (r) => r.identifier === parsed.data.resources[0],
      )
    ) {
      throw new APIError("BAD_REQUEST", {
        error: "invalid_grant",
        error_description: "Missing OAuth grant",
      });
    }
    const { userId, clientId, referenceId, resources, scopes } = parsed.data;
    await this.authorize(userId, scopes, {
      clientId,
      memberId: referenceId,
      resource: resources[0],
      refresh: model === "oauthRefreshToken",
    });
  }

  /**
   * Resolves a token from a hashed HTTP credential or a trusted job reference.
   * @param lookup - Token digest with the expected resource or stored token ID.
   * @returns The active token binding and current grant, or null for an invalid token.
   */
  async resolve(lookup: { token: string; resource: string } | { id: string }) {
    if (!this.provider) {
      return null;
    }
    const { resources } = this.provider;
    const allowed =
      this.options.features?.oauthProvider?.allowedPermissions ?? [];
    return await runAuthQuery(this.em, async () => {
      const token = await this.oAuthAccessTokenRepository?.findOne(
        {
          ...("id" in lookup ? { id: lookup.id } : { token: lookup.token }),
          revoked: null,
        },
        { populate: ["client", "session"], refresh: true },
      );
      if (
        !token ||
        token.expiresAt <= new Date() ||
        token.resources?.length !== 1 ||
        (token.session && token.session.unwrap().expiresAt <= new Date())
      ) {
        return null;
      }
      const resource = resources.find(
        (r) => r.identifier === token.resources?.[0],
      );
      if (
        !resource ||
        ("resource" in lookup && lookup.resource !== resource.identifier)
      ) {
        return null;
      }
      const identity = await this.resolveGrant(token, resource, allowed);
      return { identity, confirmation: token.confirmation };
    });
  }

  private async resolveGrant(
    token: OAuthAccessToken,
    resource: OAuthResourceOptions,
    allowed: readonly string[],
  ): Promise<AuthContextPatch | null> {
    const userId = token.user?.id;
    const memberId = token.referenceId;
    const clientId = token.client.unwrap().clientId;
    if (!userId || !memberId) {
      return null;
    }
    const identity = await this.findActiveMember(userId, { id: memberId });
    if (!identity) {
      return null;
    }
    const consent = await this.findConsent(
      userId,
      clientId,
      memberId,
      resource.identifier,
    );
    if (!consent) {
      return null;
    }
    const permissions = intersectPermissions(
      intersectPermissions(token.scopes, consent.scopes),
      oauthResourcePermissions(allowed, resource),
    );
    if (!permissions.length) {
      return null;
    }
    return {
      ...identity,
      selectedWorkspace: identity.member.workspace.unwrap(),
      session: null,
      apiKey: null,
      oauthGrant: {
        accessTokenId: token.id,
        clientId,
        memberId,
        permissions,
      },
    };
  }

  /**
   * Resolves the selected workspace at consent or the bound member afterwards.
   * @param userId - Authenticated user.
   * @param target - Workspace or membership identifier.
   * @returns The active member and user when the account is available.
   */
  private async findActiveMember(
    userId: string,
    target: { workspace: string } | { id: string },
  ) {
    const member = await this.workspaceMemberRepository?.findOne(
      { user: userId, status: "ACTIVE", ...target },
      { populate: ["user", "workspace"] },
    );
    const user = member?.user?.unwrap();
    return member && user && !isUserBanned(user) ? { member, user } : null;
  }

  /**
   * Loads the current consent for this client, membership and resource.
   * @param userId - Account owning the grant.
   * @param clientId - Verified OAuth client.
   * @param referenceId - Workspace membership ID.
   * @param resource - Required resource identifier.
   * @returns The consent when both the client and grant are active.
   */
  private async findConsent(
    userId: string,
    clientId: string,
    referenceId: string,
    resource: string,
  ) {
    const consent = await this.oAuthConsentRepository?.findOne({
      user: userId,
      client: { clientId, $or: [{ disabled: false }, { disabled: null }] },
      referenceId,
    });
    return consent?.resources?.includes(resource) ? consent : null;
  }
}
