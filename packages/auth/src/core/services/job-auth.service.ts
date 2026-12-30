import { EntityManager } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";

import { AuthAbility } from "../../common/auth.ability.js";
import { getAuthAbility } from "../../common/utils/get-auth-ability.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceMemberType } from "../../workspace/enums/workspace-member-type.enum.js";
import { WorkspaceRepository } from "../../workspace/repositories/workspace.repository.js";
import { WorkspaceMemberRepository } from "../../workspace/repositories/workspace-member.repository.js";
import { SELECTED_WORKSPACE } from "../constants/auth.constants.js";
import { User } from "../entities/user.entity.js";
import { UserRepository } from "../repositories/user.repository.js";
import type { JobPermission } from "../types/job-permission.type.js";
import { createAuthDatabaseSession } from "../utils/create-auth-database-session.util.js";
import { setAuthSession } from "../utils/set-auth-session.util.js";

const JOB_ACTOR = Symbol("JobActor");
export const JOB_SESSION = Symbol("JobSession");

interface Identity {
  userId?: string;
  workspaceId?: string;
  workspaceMemberId?: string;
  permissions: [string, string][];
}

/** Captures the actions approved for a workspace job and restores a restricted ability. */
@Injectable()
export class JobAuthService {
  /**
   * @param workspaceRepository - Workspace lookups within the restored session.
   * @param workspaceMemberRepository - Actor references and membership checks.
   * @param userRepository - User references for user-backed identities.
   */
  constructor(
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
    private readonly userRepository: UserRepository,
  ) {}

  /**
   * @param permissions - Operations required by the job's local policy.
   * @returns Actor and allowed actions for one execution.
   */
  capture(permissions: readonly JobPermission[]): Identity {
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
    const identity = {
      userId: RequestContext.get(User)?.id,
      workspaceId: workspace.id,
      workspaceMemberId: member.id,
    };
    const ability = getAuthAbility();
    const grants: [string, string][] = [];
    for (const [subject, action, mode] of permissions) {
      if (mode === "optional" && !ability.canUnrestricted(action, subject)) {
        continue;
      }
      if (subject === WorkspaceMember) {
        const target = this.workspaceMemberRepository.create(
          { workspace, type: WorkspaceMemberType.USER },
          { partial: true, persist: false },
        );
        ability.authorize(action, target);
      } else {
        ability.authorizeUnrestricted(action, subject);
      }
      grants.push([subject.name, action]);
    }
    return { ...identity, permissions: grants };
  }

  /**
   * @param auth - Worker identity captured at submission.
   * @param permissions - Policy declared by the local job definition.
   * @param context - Fresh worker root for the Auth middleware.
   */
  restore(
    auth: Identity,
    permissions: readonly JobPermission[],
    context: RequestContext,
  ): void {
    const { workspaceId, workspaceMemberId: memberId, userId } = auth;
    if (!workspaceId || !memberId) {
      throw new UnauthorizedException("Missing workspace job identity");
    }
    const rules = permissions.flatMap(([subject, action, mode]) => {
      if (
        !auth.permissions.some(
          ([entity, operation]) =>
            entity === subject.name && operation === action,
        )
      ) {
        if (mode === "optional") {
          return [];
        }
        throw new UnauthorizedException("Missing job grant");
      }
      return [
        {
          action,
          subject: [subject, subject.name],
          ...(subject === WorkspaceMember && {
            conditions: { workspaceId, type: WorkspaceMemberType.USER },
          }),
        },
      ];
    });
    context.set(JOB_SESSION, async () => {
      setAuthSession(
        RequestContext.getOrThrow(EntityManager),
        createAuthDatabaseSession({
          authenticated: true,
          userId,
          workspaceId,
          selectedWorkspaceId: workspaceId,
          memberId,
        }),
      );
      const workspace =
        await this.workspaceRepository.findOneOrFail(workspaceId);
      RequestContext.set(Workspace, workspace);
      RequestContext.set(SELECTED_WORKSPACE, workspace);
      const member = await this.workspaceMemberRepository.findOneOrFail({
        id: memberId,
        workspace: workspaceId,
        ...(userId && { user: userId }),
      });
      RequestContext.set(WorkspaceMember, member);
      if (userId) {
        RequestContext.set(User, this.userRepository.getReference(userId));
      }
      RequestContext.set(JOB_ACTOR, true);
      RequestContext.set(AuthAbility, new AuthAbility(rules));
    });
  }
}
