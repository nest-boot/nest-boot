import type { User } from "../entities/user.entity.js";

/**
 * Checks whether a permanent or time-limited ban is currently in effect.
 * @param user - User whose ban status is checked.
 * @returns Whether the ban is active.
 */
export function isUserBanned(user: User): boolean {
  return (
    user.banned &&
    (!user.banExpiresAt || user.banExpiresAt.getTime() > Date.now())
  );
}
