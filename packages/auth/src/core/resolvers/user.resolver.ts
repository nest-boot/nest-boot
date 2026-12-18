import { Args, Info, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import type { ConnectionArgsInterface } from "@nest-boot/graphql-connection";
import type { GraphQLResolveInfo } from "graphql";

import { filterPermissionValues } from "../../common/utils/filter-permission-values.util.js";
import { AccountConnection } from "../dtos/account.connection.js";
import { AccountConnectionArgs } from "../dtos/account-connection.args.js";
import { SessionConnection } from "../dtos/session.connection.js";
import { SessionConnectionArgs } from "../dtos/session-connection.args.js";
import type { Account } from "../entities/account.entity.js";
import type { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import { UserPermission } from "../enums/user-permission.enum.js";
import { AccountService } from "../services/account.service.js";
import { SessionService } from "../services/session.service.js";

/** Self-service relations on authenticated users. */
@Resolver(() => User)
export class UserResolver {
  /**
   * Resolves grants supported by the current GraphQL permission catalog.
   * @param user - Identity or credential whose stored grants are being presented.
   * @param info - Field metadata from the current schema.
   * @returns Serializable permission values without mutating effective grants.
   */
  @ResolveField(() => [UserPermission], {
    description:
      "Explicit platform permission grants stored on this user account.",
  })
  permissions(
    @Parent() user: User,
    @Info() info: Pick<GraphQLResolveInfo, "returnType">,
  ): string[] {
    return filterPermissionValues(user.permissions, info.returnType);
  }

  /**
   * Creates this resolver.
   * @param sessionService - Self-session queries.
   * @param accountService - Linked account queries.
   */
  constructor(
    private readonly sessionService: SessionService,
    private readonly accountService: AccountService,
  ) {}

  /**
   * Lists active sessions belonging to the parent user after service authorization.
   * @param user - The user whose account is being accessed.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated active sessions belonging to the user.
   */
  @ResolveField(() => SessionConnection, {
    description: "Active sessions belonging to this user account.",
  })
  async sessions(
    @Parent() user: User,
    @Args({ type: () => SessionConnectionArgs })
    args: ConnectionArgsInterface<Session>,
  ) {
    return await this.sessionService.getSessionConnectionByUser(user, args);
  }

  /**
   * Paginates the parent's linked accounts after service authorization.
   * @param user - The user whose account is being accessed.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated linked accounts with credentials omitted.
   */
  @ResolveField(() => AccountConnection, {
    description:
      "Authentication provider accounts linked to this user, with secret tokens omitted.",
  })
  async accounts(
    @Parent() user: User,
    @Args({ type: () => AccountConnectionArgs })
    args: ConnectionArgsInterface<Account>,
  ) {
    return await this.accountService.getAccountConnectionByUser(user, args);
  }
}
