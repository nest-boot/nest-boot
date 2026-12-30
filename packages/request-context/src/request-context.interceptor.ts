import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import type { Request, Response } from "express";
import { Observable } from "rxjs";

import {
  REQUEST as CTX_REQUEST_TOKEN,
  RESPONSE as CTX_RESPONSE_TOKEN,
  TIMEZONE,
} from "./request-context.constants.js";
import { RequestContext } from "./request-context.js";
import { readTimezone } from "./utils/read-timezone.util.js";

/**
 * NestJS interceptor that creates request context for HTTP and GraphQL requests.
 *
 * This interceptor serves as a fallback for cases where the middleware doesn't
 * run (e.g., GraphQL resolvers). It:
 * - Creates a new RequestContext if one doesn't already exist
 * - Uses the `x-request-id` header as the context ID if provided
 * - Stores available request and response objects in the fallback context
 * - Supports both HTTP and GraphQL execution contexts
 * - Categorizes fallback contexts as `"http"` to match contexts created by
 *   the request middleware; NestJS may still report the resolver execution
 *   context type as `"graphql"`
 *
 * The interceptor is automatically registered by RequestContextModule.
 * @example
 * The interceptor is typically used automatically, but can be applied manually:
 * ```typescript
 * import { Controller, UseInterceptors } from '@nestjs/common';
 * import { RequestContextInterceptor } from '@nest-boot/request-context';
 *
 * @Controller()
 * @UseInterceptors(RequestContextInterceptor)
 * export class MyController {}
 * ```
 */
@Injectable()
export class RequestContextInterceptor implements NestInterceptor {
  /**
   * Creates a request context interceptor instance.
   * @param moduleRef - Nest module reference used to resolve dependencies.
   */
  constructor(private readonly moduleRef?: ModuleRef) {}

  /**
   * Intercepts the request and wraps execution in a request context.
   * @template T - The type of the response
   * @param executionContext - The NestJS execution context
   * @param next - The call handler for the next interceptor or handler
   * @returns An observable of the response
   */
  intercept<T>(
    executionContext: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<T> {
    const contextType = executionContext.getType<string>();

    if (
      RequestContext.isActive() ||
      !["http", "graphql"].includes(contextType)
    ) {
      return next.handle();
    }

    let request: Request | undefined;
    let response: Response | undefined;

    if (contextType === "graphql") {
      const graphqlContext = executionContext.getArgByIndex<
        GraphqlHttpContext | undefined
      >(2);
      request = graphqlContext?.req;
      response = graphqlContext?.res ?? graphqlContext?.req?.res;
    } else {
      const http = executionContext.switchToHttp();
      request = http.getRequest<Request | undefined>();
      response = http.getResponse<Response | undefined>();
    }

    const ctx = new RequestContext({
      id: request?.get?.("x-request-id"),
      moduleRef: this.moduleRef,
      type: "http",
    });

    if (request) {
      ctx.set<Request>(CTX_REQUEST_TOKEN, request);
      const timezone = readTimezone(request.headers);
      if (timezone) {
        ctx.set(TIMEZONE, timezone);
      }
    }
    if (response) {
      ctx.set<Response>(CTX_RESPONSE_TOKEN, response);
    }

    return new Observable((subscriber) => {
      let resolveTermination!: () => void;
      let rejectTermination!: (reason: unknown) => void;
      let terminated = false;
      const termination = new Promise<void>((resolve, reject) => {
        resolveTermination = () => {
          if (!terminated) {
            terminated = true;
            resolve();
          }
        };
        rejectTermination = (reason) => {
          if (!terminated) {
            terminated = true;
            // RxJS permits arbitrary error values and they must be forwarded intact.
            // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
            reject(reason);
          }
        };
      });
      let subscribeToSource!: (source: Observable<T>) => void;
      const sourceSubscription = new Observable<T>((sourceSubscriber) => {
        subscribeToSource = (source) => {
          source.subscribe(sourceSubscriber);
        };
      }).subscribe({
        next: (res) => {
          subscriber.next(res);
        },
        error: (err: unknown) => {
          rejectTermination(err);
        },
        complete: () => {
          resolveTermination();
        },
      });

      subscriber.add(sourceSubscription);
      subscriber.add(resolveTermination);

      void RequestContext.run(async () => {
        if (subscriber.closed) {
          return;
        }

        try {
          const source = next.handle();
          if (!subscriber.closed) {
            subscribeToSource(source);
          }
        } catch (err) {
          rejectTermination(err);
        }

        await termination;
      }, ctx).then(
        () => {
          if (!subscriber.closed) {
            subscriber.complete();
          }
        },
        (err: unknown) => {
          if (!subscriber.closed) {
            subscriber.error(err);
          }
        },
      );
    });
  }
}

interface GraphqlHttpContext {
  req?: Request;
  res?: Response;
}
