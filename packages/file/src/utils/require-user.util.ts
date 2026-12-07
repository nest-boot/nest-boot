import type { User } from "@nest-boot/auth";
import { ForbiddenException } from "@nestjs/common";

/**
 * Requires an authenticated user scope, optionally matching a target user.
 * @param user - The authenticated user, if present.
 * @param target - Optional parent user being accessed.
 * @returns The verified user.
 */
export function requireUser(user: User | null, target?: User): User {
  if (!user) {
    throw new ForbiddenException("An authenticated user is required");
  }
  if (target && String(target.id) !== String(user.id)) {
    throw new ForbiddenException("The operation belongs to another user");
  }
  return user;
}
