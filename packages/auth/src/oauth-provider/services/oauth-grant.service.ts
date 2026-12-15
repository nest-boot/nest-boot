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
import { OAuthConsentRepository } from "../repositories/oauth-consent.repository.js";

/** Validates live workspace grants independently of the browser's workspace cookie. */
@Injectable()
export class OAuthGrantService {
  constructor(
    private readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN) private readonly options: AuthModuleOptions,
    @Inject(WorkspaceMemberRepository)
    private readonly workspaceMemberRepository: WorkspaceMemberRepository | null,
    @Inject(OAuthConsentRepository)
    private readonly oAuthConsentRepository: OAuthConsentRepository | null,
  ) {}

  /**
   * Binds a grant to an active human membership for consent, issuance and refresh.
   * @param userId - Authenticated account identifier.
   * @param scopes - Requested delegated permissions.
   * @param grant - Verified client and membership reference for token issuance.
   * @param grant.memberId - Stored membership reference.
   * @param grant.clientId - Verified OAuth client identifier.
   * @param grant.refresh - Whether the client is rotating an offline credential.
   * @returns The stable membership reference.
   */
  async authorize(
    userId: string | undefined,
    scopes: readonly string[],
    grant?: { memberId: string; clientId: string; refresh: boolean },
  ) {
    const target = grant?.memberId ?? consentWorkspace.getStore();
    if (!userId || !target || !z.uuid().safeParse(target).success) {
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
      const allowed = this.options.oauthProvider?.allowedPermissions ?? [];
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

  /**
   * Checks a verified token against the live client, consent, account and membership.
   * @param claims - Signed OAuth access token payload.
   * @returns A request identity or null for an invalidated grant.
   */
  async resolve(claims: unknown): Promise<AuthContextPatch | null> {
    const oauthProvider = this.options.oauthProvider;
    if (!oauthProvider) {
      return null;
    }
    const parsed = z
      .object({
        sub: z.uuid(),
        member_id: z.uuid(),
        client_id: z.string().min(1),
        azp: z.string(),
        scope: z.string(),
      })
      .safeParse(claims);
    if (!parsed.success || parsed.data.client_id !== parsed.data.azp) {
      return null;
    }
    const {
      sub,
      member_id: memberId,
      client_id: clientId,
      scope,
    } = parsed.data;
    return await runAuthQuery(this.em, async () => {
      const identity = await this.findActiveMember(sub, { id: memberId });
      if (!identity) {
        return null;
      }
      const consent = await this.findConsent(sub, clientId, memberId);
      if (!consent) {
        return null;
      }
      const permissions = intersectPermissions(
        intersectPermissions(scope.split(" "), consent.scopes),
        oauthProvider.allowedPermissions,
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
          ownerType: "workspace_member",
          clientId,
          memberId,
          permissions,
        },
      };
    });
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
   * @returns The consent when both the client and grant are active.
   */
  private async findConsent(
    userId: string,
    clientId: string,
    referenceId: string,
  ) {
    const consent = await this.oAuthConsentRepository?.findOne({
      user: userId,
      client: { clientId, $or: [{ disabled: false }, { disabled: null }] },
      referenceId,
    });
    const resource = this.options.oauthProvider?.resource;
    return resource && consent?.resources?.includes(resource) ? consent : null;
  }
}
