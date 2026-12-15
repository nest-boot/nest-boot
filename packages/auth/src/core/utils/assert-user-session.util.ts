import { ForbiddenException } from "@nestjs/common";

import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { User } from "../entities/user.entity.js";
import { assertCurrentUser } from "./assert-current-user.util.js";

/**
 * Validates the identity bound to a self-service operation.
 * @param user - Value used for this operation.
 */
export function assertUserSession(user: User): void {
  assertCurrentUser(user);
  if (getCurrentAccessCredential()) {
    throw new ForbiddenException(
      "This self-service operation requires a user session",
    );
  }
}
