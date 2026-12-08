import type { EntityManager } from "@mikro-orm/core";
import { BadRequestException } from "@nestjs/common";

import type { BanUserOptions } from "../../admin/interfaces/ban-user-options.interface.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { getCurrentApiKey } from "../../api-key/utils/get-current-api-key.util.js";
import { Session } from "../entities/session.entity.js";
import type { User } from "../entities/user.entity.js";

/**
 * Bans a user and immediately revokes all of their sessions within a transaction.
 * @param em - Entity manager used for persistence.
 * @param user - Authorized target user to ban.
 * @param input - Optional ban reason and duration in seconds.
 * @returns Banned user entity.
 */
export async function banAuthUser(
  em: EntityManager,
  user: User,
  input: BanUserOptions = {},
): Promise<User> {
  const banExpiresAt =
    input.banExpiresIn === undefined
      ? null
      : new Date(Date.now() + input.banExpiresIn * 1000);
  if (
    input.banExpiresIn !== undefined &&
    (!Number.isSafeInteger(input.banExpiresIn) ||
      input.banExpiresIn <= 0 ||
      Number.isNaN(banExpiresAt?.getTime()))
  ) {
    throw new BadRequestException(
      "Ban duration must be a positive integer number of seconds",
    );
  }
  const previous = {
    banned: user.banned,
    banReason: user.banReason,
    banExpiresAt: user.banExpiresAt,
  };
  user.banned = true;
  user.banReason = input.banReason ?? null;
  user.banExpiresAt = banExpiresAt;
  const apiKey = getCurrentApiKey();

  try {
    await em.transactional(
      async (tx) => {
        // Persist the final use in the same transaction before revoking identity.
        if (apiKey?.ownerType === "user" && apiKey.user?.id === user.id) {
          const now = new Date();
          await tx.nativeUpdate(
            ApiKey,
            { id: apiKey.id },
            {
              lastUsedAt: now,
              updatedAt: now,
            },
          );
        }
        await tx.nativeDelete(Session, {
          $or: [{ user: String(user.id) }, { impersonatedBy: user }],
        });
        await tx.persist(user).flush();
      },
      { clear: true },
    );
  } catch (error) {
    Object.assign(user, previous);
    throw error;
  }

  return user;
}
