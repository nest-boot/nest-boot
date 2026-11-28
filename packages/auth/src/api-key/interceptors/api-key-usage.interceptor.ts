import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { mergeMap, type Observable } from "rxjs";

import { ApiKeyAuthenticationService } from "../services/api-key-authentication.service.js";
import { getCurrentApiKey } from "../utils/get-current-api-key.util.js";

/** Records successful requests authenticated with an API key. */
@Injectable()
export class ApiKeyUsageInterceptor implements NestInterceptor {
  /**
   * Creates the API-key usage interceptor.
   * @param apiKeyAuthenticationService - Service for validating or managing API keys.
   */
  constructor(
    private readonly apiKeyAuthenticationService: ApiKeyAuthenticationService,
  ) {}

  /**
   * Updates the usage timestamp after a successful handler result.
   * @param _context - Nest execution context for the intercepted request.
   * @param next - Next handler in the Nest execution chain.
   * @returns Observable that records usage after a successful handler result.
   */
  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const apiKey = getCurrentApiKey();
    const recordUsage = apiKey
      ? this.apiKeyAuthenticationService.captureUsage(apiKey)
      : null;
    return next.handle().pipe(
      mergeMap(async (value: unknown) => {
        if (recordUsage) {
          await recordUsage();
        }
        return value;
      }),
    );
  }
}
