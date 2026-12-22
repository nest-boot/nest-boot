import { EntityRepository, Repository } from "@nest-boot/database";

import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import { User } from "../entities/user.entity.js";

@Repository(User)
export class UserRepository extends EntityRepository<User> {
  /**
   * Looks up the invited account without releasing the caller's workspace lock.
   * @param email - Email address on the invitation.
   * @returns The matching user ID, or null if the account does not exist.
   */
  async findIdForWorkspaceInvitation(email: string): Promise<string | null> {
    const em = this.em;
    const read = async () => {
      const user = await this.findOne(
        { email: email.trim().toLowerCase() },
        { fields: ["id"], filters: false },
      );
      return user ? String(user.id) : null;
    };
    if (!em.getSessionContext() || !em.isInTransaction()) {
      return await runAuthQuery(em, read);
    }
    // Keep privileged reads out of the caller's identity map while sharing its connection.
    // The savepoint restores the caller's role if the lookup fails.
    const reader = em.fork({ keepTransactionContext: true });
    return await reader.transactional(async (manager) => {
      const connection = manager.getConnection();
      const transaction = manager.getTransactionContext();
      // eslint-disable-next-line nest-boot/database-no-raw-sql -- Read the actual role on this transaction before temporarily switching it.
      const [{ role }]: { role: string }[] = await connection.execute(
        "select current_user as role",
        [],
        "all",
        transaction,
      );
      // eslint-disable-next-line nest-boot/database-no-raw-sql -- Switch roles locally without releasing the workspace lock.
      await connection.execute("set local role none", [], "run", transaction);
      const result = await read();
      // eslint-disable-next-line nest-boot/database-no-raw-sql -- Restore the caller's role on the same transaction.
      await connection.execute(
        `set local role "${role.replaceAll('"', '""')}"`,
        [],
        "run",
        transaction,
      );
      return result;
    });
  }
}
