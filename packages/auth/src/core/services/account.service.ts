import { type ConnectionResult } from "@nest-boot/graphql-connection";
import { ForbiddenException, Injectable } from "@nestjs/common";

import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { ACCOUNT_CREDENTIAL_FIELDS } from "../constants/auth.constants.js";
import { AccountConnection } from "../dtos/account.connection.js";
import type { AccountConnectionArgs } from "../dtos/account-connection.args.js";
import type { Account } from "../entities/account.entity.js";
import type { User } from "../entities/user.entity.js";
import { assertCurrentUser } from "../utils/assert-current-user.util.js";

/** Safe account queries scoped to the current user session and application RLS. */
@Injectable()
export class AccountService {
  /**
   * Paginates the current session user's accounts without loading credentials.
   * @param user - The user whose account is being accessed.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated provider accounts with credentials omitted.
   */
  async getAccountConnectionByUser(
    user: User,
    args: AccountConnectionArgs,
  ): Promise<
    ConnectionResult<Omit<Account, (typeof ACCOUNT_CREDENTIAL_FIELDS)[number]>>
  > {
    assertCurrentUser(user);
    if (getCurrentAccessCredential()) {
      throw new ForbiddenException(
        "Account inspection requires a user session",
      );
    }
    const connection = await AccountConnection.find(args, {
      where: { user: String(user.id) },
    });
    return {
      ...connection,
      edges: connection.edges.map((edge) => ({
        ...edge,
        node: omitCredentials(edge.node, ACCOUNT_CREDENTIAL_FIELDS),
      })),
    };
  }
}
