import { EntityManager } from "@mikro-orm/core";
import { DatabaseSession } from "@nest-boot/database";
import type { JobAuthorization, JobHeaders } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { z } from "zod";

import { ApiKeyAuthenticationService } from "../../api-key/services/api-key-authentication.service.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import type { AuthContextPatch } from "../../core/interfaces/auth-context-patch.interface.js";
import { AuthContextService } from "../../core/services/auth-context.service.js";
import { createAuthDatabaseSession } from "../../core/utils/create-auth-database-session.util.js";
import { isUserBanned } from "../../core/utils/is-user-banned.util.js";
import { OAuthGrantService } from "../../oauth-provider/services/oauth-grant.service.js";
import { WorkspaceMemberType } from "../../workspace/enums/workspace-member-type.enum.js";
import { WorkspaceMemberRepository } from "../../workspace/repositories/workspace-member.repository.js";
import { currentJobSubmitter } from "../utils/current-job-submitter.util.js";
import { jobAuthorizationHeaders } from "../utils/job-authorization-headers.util.js";

const id = z.string().min(1);
const jobAuthSchema = z
  .strictObject({
    "auth-workspace-id": id,
    "auth-workspace-member-id": id,
    "auth-user-id": id.optional(),
    "auth-api-key-id": id.optional(),
    "auth-oauth-access-token-id": id.optional(),
  })
  .refine(
    (headers) =>
      !(headers["auth-api-key-id"] && headers["auth-oauth-access-token-id"]),
  );
type JobAuth = z.infer<typeof jobAuthSchema>;

const JOB_ACTOR = Symbol("JobActor");

/** Captures workspace identity and revalidates the original credential on every attempt. */
@Injectable()
export class JobAuthService implements JobAuthorization {
  readonly select = jobAuthorizationHeaders;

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
  capture(): JobHeaders {
    if (
      !RequestContext.isActive() ||
      RequestContext.current().type === "queue" ||
      RequestContext.get(JOB_ACTOR)
    ) {
      throw new ForbiddenException("A submitting request is required");
    }
    const headers = currentJobSubmitter();
    if (!headers) {
      throw new ForbiddenException(
        "An authorized workspace member is required",
      );
    }
    return headers;
  }

  /** Sets the anonymous database role until the submitter is verified. */
  prepareSession(): void {
    DatabaseSession.add(createAuthDatabaseSession());
  }

  /**
   * @param headers - Authorization headers captured at submission.
   */
  async restore(headers: JobHeaders): Promise<void> {
    const result = jobAuthSchema.safeParse(headers);
    if (!result.success) {
      throw new UnauthorizedException("Invalid workspace job identity");
    }
    const auth = result.data;
    const identity = await this.resolveIdentity(auth);
    if (
      !identity?.selectedWorkspace ||
      !identity.member ||
      identity.selectedWorkspace.id !== auth["auth-workspace-id"] ||
      identity.member.id !== auth["auth-workspace-member-id"] ||
      identity.user?.id !== auth["auth-user-id"]
    ) {
      throw new UnauthorizedException("Invalid workspace job identity");
    }
    this.authContextService.initialize(identity);
    RequestContext.set(JOB_ACTOR, true);
  }

  private async resolveIdentity(
    auth: JobAuth,
  ): Promise<AuthContextPatch | null> {
    if (auth["auth-oauth-access-token-id"]) {
      const token = await this.oAuthGrantService.resolve({
        id: auth["auth-oauth-access-token-id"],
      });
      return token?.identity ?? null;
    }
    if (auth["auth-api-key-id"]) {
      const validation = await this.apiKeyAuthenticationService?.restore(
        auth["auth-api-key-id"],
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
      if (validation.user.id !== auth["auth-user-id"]) {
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
    const {
      "auth-workspace-id": workspaceId,
      "auth-workspace-member-id": workspaceMemberId,
      "auth-user-id": userId,
    } = auth;
    const members = this.workspaceMemberRepository;
    if (!userId || !members) {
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
