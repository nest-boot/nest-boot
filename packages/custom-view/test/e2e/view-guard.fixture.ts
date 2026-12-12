import { type ExecutionContext, Injectable, Scope } from "@nestjs/common";

@Injectable({ scope: Scope.REQUEST })
export class ViewGuard {
  static handlers = new Set<string>();

  canActivate(context: ExecutionContext) {
    ViewGuard.handlers.add(context.getHandler().name);
    return true;
  }
}
