import { EntityManager } from "@mikro-orm/core";
import { DatabaseSession } from "@nest-boot/database";
import type { JobAuth, JobAuthorization } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";

import { ApiKeyAuthenticationService } from "../../api-key/services/api-key-authentication.service.js";
import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthContextPatch } from "../../core/interfaces/auth-context-patch.interface.js";
import { AuthContextService } from "../../core/services/auth-context.service.js";
import { createAuthDatabaseSession } from "../../core/utils/create-auth-database-session.util.js";
import { isUserBanned } from "../../core/utils/is-user-banned.util.js";
import { OAuthGrantService } from "../../oauth-provider/services/oauth-grant.service.js";
import { isOAuthGrant } from "../../oauth-provider/utils/is-oauth-grant.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceMemberType } from "../../workspace/enums/workspace-member-type.enum.js";
import { WorkspaceMemberRepository } from "../../workspace/repositories/workspace-member.repository.js";

const JOB_ACTOR = Symbol("JobActor");

/** Captures workspace identity and revalidates the original credential on every attempt. */
@Injectable()
export class JobAuthService implements JobAuthorization {
  constructor(
    @Inject(WorkspaceMemberRepository)
    private readonly workspaceMemberRepository: WorkspaceMemberRepository | null,
    @Inject(ApiKeyAuthenticationService)
    private readonly apiKeyAuthenticationService: ApiKeyAuthenticationService | null,
    private readonly oAuthGrantService: OAuthGrantService,
    private readonly authContextService: AuthContextService,
  ) {}

  /**
   * @returns Verified actor and credential references without any secrets.
   */
  capture(): JobAuth {
    if (
      !RequestContext.isActive() ||
      RequestContext.current().type === "queue" ||
      RequestContext.get(JOB_ACTOR)
    ) {
      throw new ForbiddenException("A submitting request is required");
    }
    const workspace = RequestContext.get(Workspace);
    const member = RequestContext.get(WorkspaceMember);
    if (!workspace || !member) {
      throw new ForbiddenException(
        "An authorized workspace member is required",
      );
    }
    const credential = getCurrentAccessCredential();
    return {
      userId: RequestContext.get(User)?.id,
      workspaceId: workspace.id,
      workspaceMemberId: member.id,
      ...(isOAuthGrant(credential)
        ? { oauthAccessTokenId: credential.accessTokenId }
        : credential
          ? { apiKeyId: credential.id }
          : {}),
    };
  }

  /** Sets the anonymous database role until the submitter is verified. */
  prepareSession(): void {
    DatabaseSession.add(createAuthDatabaseSession());
  }

  /**
   * @param auth - Trusted actor identifiers from the queue.
   */
  async restore(auth: JobAuth): Promise<void> {
    const identity = await this.resolveIdentity(auth);
    if (
      !identity?.selectedWorkspace ||
      !identity.member ||
      identity.selectedWorkspace.id !== auth.workspaceId ||
      identity.member.id !== auth.workspaceMemberId ||
      identity.user?.id !== auth.userId
    ) {
      throw new UnauthorizedException("Invalid workspace job identity");
    }
    this.authContextService.initialize(identity);
    RequestContext.set(JOB_ACTOR, true);
  }

  private async resolveIdentity(
    auth: JobAuth,
  ): Promise<AuthContextPatch | null> {
    if (auth.oauthAccessTokenId) {
      const token = await this.oAuthGrantService.resolve({
        id: auth.oauthAccessTokenId,
      });
      return token?.identity ?? null;
    }
    if (auth.apiKeyId) {
      const validation = await this.apiKeyAuthenticationService?.restore(
        auth.apiKeyId,
      );
      if (!validation || "systemAccount" in validation) {
        return null;
      }
      if ("member" in validation) {
        return {
          apiKey: validation.apiKey,
          user: validation.user,
          member: validation.member,
          selectedWorkspace: validation.workspace,
          session: null,
        };
      }
      if (validation.user.id !== auth.userId) {
        return null;
      }
      return await this.resolveMemberIdentity(auth, validation.apiKey);
    }
    return await this.resolveMemberIdentity(auth, null);
  }

  private async resolveMemberIdentity(
    auth: JobAuth,
    apiKey: AuthContextPatch["apiKey"],
  ): Promise<AuthContextPatch | null> {
    const { workspaceId, workspaceMemberId, userId } = auth;
    const members = this.workspaceMemberRepository;
    if (!userId || !workspaceId || !workspaceMemberId || !members) {
      return null;
    }
    return await runAuthQuery(
      RequestContext.getOrThrow(EntityManager),
      async () => {
        const member = await members.findOne(
          {
            id: workspaceMemberId,
            workspace: workspaceId,
            user: userId,
            status: "ACTIVE",
            type: WorkspaceMemberType.USER,
          },
          { populate: ["workspace", "user"], refresh: true },
        );
        const user = member?.user?.unwrap();
        if (!member || !user || isUserBanned(user)) {
          return null;
        }
        return {
          apiKey,
          user,
          member,
          selectedWorkspace: member.workspace.unwrap(),
          session: null,
        };
      },
    );
  }
}
