import type { HTTPGraphQLRequest } from "@apollo/server";
import { HeaderMap } from "@apollo/server";
import type { Request } from "express";
import type { ExecutionResult } from "graphql";
import { GraphQLError } from "graphql";

/** Carries the accepted stream from Apollo to the SSE handler. */
export class SubscriptionRequest implements HTTPGraphQLRequest {
  readonly method = "POST";
  readonly headers = new HeaderMap();
  readonly search: string;
  readonly body: unknown;
  stream?: AsyncIterableIterator<ExecutionResult>;
  onEnd?: (errors?: readonly GraphQLError[]) => void;

  constructor(req: Request) {
    const query = req.url.indexOf("?");
    this.search = query === -1 ? "" : req.url.slice(query);
    this.body = req.body;
    for (const [key, value] of Object.entries(req.headers)) {
      if (value !== undefined) {
        this.headers.set(key, Array.isArray(value) ? value.join(", ") : value);
      }
    }
  }
}
