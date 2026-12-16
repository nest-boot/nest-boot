import { RequestContext } from "@nest-boot/request-context";
import { Injectable } from "@nestjs/common";

@Injectable()
export class TraceService {
  /** @returns The ID attached to the current HTTP request. */
  current() {
    return { requestId: RequestContext.id };
  }
}
