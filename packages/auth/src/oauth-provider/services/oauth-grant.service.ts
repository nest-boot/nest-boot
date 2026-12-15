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
import { consentWorkspace } from "../constants/oauth-provider.constants.js";
import { OAuthClientRepository } from "../repositories/oauth-client.repository.js";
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
    @Inject(OAuthClientRepository)
    private readonly oAuthClientRepository: OAuthClientRepository | null,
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
    const member = await runAuthQuery(
      this.em,
      async () =>
        await this.workspaceMemberRepository?.findOne(
          {
            user: userId,
            status: "ACTIVE",
            ...(grant ? { id: target } : { workspace: target }),
          },
          { populate: ["user"] },
        ),
    );
    const user = member?.user?.unwrap();
    const permissions = member
      ? resolveWorkspaceMemberPermissions(this.options, member)
      : [];
    const requested = scopes.filter((scope) => scope !== "offline_access");
    const allowed = this.options.oauthProvider?.allowedPermissions ?? [];
    if (
      !member ||
      !user ||
      isUserBanned(user) ||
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
      const consent = await runAuthQuery(this.em, () =>
        this.findConsent(userId, grant.clientId, member.id),
      );
      if (
        !consent ||
        (grant.refresh && !consent.scopes.includes("offline_access")) ||
        !scopes.every((scope) => consent.scopes.includes(scope))
      ) {
        throw new APIError("BAD_REQUEST", {
          error: "invalid_grant",
          error_description: "Workspace consent is no longer valid",
        });
      }
    }
    return member.id;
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
      const member = await this.workspaceMemberRepository?.findOne(
        { id: memberId, user: sub, status: "ACTIVE" },
        { populate: ["user", "workspace"] },
      );
      const user = member?.user?.unwrap();
      if (!member || !user || isUserBanned(user)) {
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
        user,
        member,
        selectedWorkspace: member.workspace.unwrap(),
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
    const client = await this.oAuthClientRepository?.findOne({ clientId });
    const resource = this.options.oauthProvider?.resource;
    if (!resource || !client || client.disabled) {
      return null;
    }
    const consent = await this.oAuthConsentRepository?.findOne({
      user: userId,
      client: clientId,
      referenceId,
    });
    return consent?.resources?.includes(resource) ? consent : null;
  }
}
