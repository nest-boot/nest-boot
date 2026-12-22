import { Args, ID, Mutation, Resolver } from "@nest-boot/graphql";

import { Session } from "../../core/entities/session.entity.js";
import { User } from "../../core/entities/user.entity.js";
import { SessionService } from "../../core/services/session.service.js";
import { AdminUserService } from "../services/admin-user.service.js";

/** Optional session administration and impersonation. */
@Resolver(() => Session)
export class AdminSessionResolver {
  /**
   * Creates this resolver.
   * @param sessionService - Authorized session administration.
   * @param adminUserService - Administrative impersonation lifecycle.
   */
  constructor(
    private readonly sessionService: SessionService,
    private readonly adminUserService: AdminUserService,
  ) {}

  /**
   * Revokes one user session by its public ID.
   * @param userId - Identifier of the user that owns the resource.
   * @param id - Identifier of the record to access.
   * @returns Whether the selected session was revoked.
   */
  @Mutation(() => Boolean, {
    description:
      "Administratively revokes a single active session belonging to the specified user.",
  })
  async sessionRevoke(
    @Args("userId", {
      type: () => ID,
      description: "ID of the user who owns the session.",
    })
    userId: string,
    @Args("id", {
      type: () => ID,
      description: "ID of the session to revoke.",
    })
    id: string,
  ): Promise<boolean> {
    return await this.sessionService.revokeSession(userId, id);
  }

  /**
   * Revokes all sessions belonging to a user.
   * @param userId - Identifier of the user that owns the resource.
   * @returns True after the requested sessions are revoked.
   */
  @Mutation(() => Boolean, {
    description:
      "Administratively revokes all active sessions belonging to the specified user.",
  })
  async userSessionsRevoke(
    @Args("userId", {
      type: () => ID,
      description: "ID of the user whose sessions should be revoked.",
    })
    userId: string,
  ): Promise<boolean> {
    await this.sessionService.revokeUserSessions(userId);
    return true;
  }

  /**
   * Starts a browser session that acts as another user.
   * @param id - Identifier of the record to access.
   * @returns User represented by the new impersonation session.
   */
  @Mutation(() => User, {
    description:
      "Starts an administrative impersonation session acting as the target user.",
  })
  async userImpersonationStart(
    @Args("id", {
      type: () => ID,
      description: "ID of the user account to impersonate.",
    })
    id: string,
  ): Promise<User> {
    return await this.adminUserService.impersonateUserSession(id);
  }

  /**
   * Restores the administrator session that started impersonation.
   * @returns Restored administrator, or null when there was no impersonation session.
   */
  @Mutation(() => User, {
    nullable: true,
    description:
      "Ends the current impersonation session and restores the original administrator session, or returns null if not impersonating.",
  })
  async userImpersonationStop(): Promise<User | null> {
    return await this.adminUserService.stopImpersonatingSession();
  }
}
