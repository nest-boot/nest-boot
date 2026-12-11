import { EntityManager } from "@mikro-orm/core";
import { EntityRepository, Repository } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";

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
    const em = this.getEntityManager();
    const read = async (manager: EntityManager) => {
      const user = await this.withManager(manager).findOne(
        { email: email.trim().toLowerCase() },
        { fields: ["id"], filters: false },
      );
      return user ? String(user.id) : null;
    };
    const current = em.getContext(false);
    if (!current.getSessionContext() && !current.global) {
      return await read(current);
    }
    if (!current.isInTransaction()) {
      return await runAuthQuery(em, read);
    }
    // Reuse the locked transaction's connection. The isolated identity lookup
    // runs in a savepoint so errors restore the caller's role on rollback.
    const reader = current.fork({
      useContext: false,
      keepTransactionContext: true,
    });
    const run = () =>
      reader.transactional(async (manager) => {
        const connection = manager.getConnection();
        const transaction = manager.getTransactionContext();
        const [{ role }]: { role: string }[] = await connection.execute(
          "select current_user as role",
          [],
          "all",
          transaction,
        );
        await connection.execute("set local role none", [], "run", transaction);
        RequestContext.set(EntityManager, manager);
        const result = await read(manager);
        await connection.execute(
          `set local role "${role.replaceAll('"', '""')}"`,
          [],
          "run",
          transaction,
        );
        return result;
      });
    return await RequestContext.run(
      run,
      RequestContext.isActive() ? undefined : { type: "invitation-identity" },
    );
  }
}
