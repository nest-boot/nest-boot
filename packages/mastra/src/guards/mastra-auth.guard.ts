import { Mastra } from "@mastra/core/mastra";
import { authorize } from "@nest-boot/auth";
import { type CanActivate, Injectable } from "@nestjs/common";

/** Guard enforcing `manage` permission on {@link Mastra} for the Mastra HTTP API. */
@Injectable()
export class MastraAuthGuard implements CanActivate {
  /**
   * Authorizes the active request against `manage` on {@link Mastra}.
   * @returns `true` when the request is allowed to access the Mastra HTTP API.
   */
  canActivate(): boolean {
    authorize("manage", Mastra);
    return true;
  }
}
