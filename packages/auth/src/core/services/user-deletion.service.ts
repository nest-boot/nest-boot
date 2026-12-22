import { EntityManager, LockMode } from "@mikro-orm/core";
import { Injectable, NotFoundException } from "@nestjs/common";

import { User } from "../entities/user.entity.js";
import { UserRepository } from "../repositories/user.repository.js";

/** Coordinates transactional deletion of users and auth-owned dependants. */
@Injectable()
export class UserDeletionService {
  /**
   * Creates the internal user-deletion coordinator.
   * @param userRepository - Repository for user records.
   * @param em - Entity manager used for persistence.
   */
  constructor(
    private readonly userRepository: UserRepository,
    private readonly em: EntityManager,
  ) {}

  /**
   * Deletes one user and its foreign-key dependants atomically.
   * Workspaces and independent system or service accounts survive user deletion.
   * When the injected manager has a session, root deletion retains RLS and the
   * built-in foreign keys cascade deletion to auth dependants.
   * @param userId - Identifier of the user that owns the resource.
   * @param beforeDelete - Hook invoked before the user is deleted.
   * @returns Metadata of the deleted user.
   */
  async deleteUser(
    userId: string,
    beforeDelete?: () => Promise<void>,
  ): Promise<User | null> {
    const scoped = !!this.em.getContext(false).getSessionContext();
    return await this.em.transactional(
      async () => {
        const user = await this.userRepository.findOne(
          { id: userId },
          scoped
            ? { refresh: true }
            : { filters: false, lockMode: LockMode.PESSIMISTIC_WRITE },
        );
        if (!user) {
          return null;
        }

        await beforeDelete?.();
        // Delete only the root; foreign keys clean up dependants even under RLS.
        // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Check the affected count while the database cascades dependent deletes.
        const count = await this.userRepository.nativeDelete({
          id: userId,
        });
        if (count !== 1) {
          throw new NotFoundException("User not found");
        }
        return user;
      },
      scoped ? { clear: true } : {},
    );
  }
}
