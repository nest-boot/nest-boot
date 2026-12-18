import { HttpException } from "@nestjs/common";
import * as fc from "fast-check";
import { GraphQLError } from "graphql";

import { toGraphQLRequestError } from "./to-graphql-request-error.util.js";

it("adds a request status without overwriting response headers or changing the original error", () => {
  const headers = new Map([["www-authenticate", "Bearer"]]);
  const error = new GraphQLError("Sign in", {
    extensions: { code: "UNAUTHENTICATED", http: { headers } },
  });
  expect(toGraphQLRequestError(error, false, []).extensions.http).toEqual({
    status: 401,
    headers,
  });
  expect(error.extensions.http).toEqual({ headers });
});

it("preserves the HTTP status and business code while masking server messages", async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: 400, max: 599 }),
      fc.string({ maxLength: 32 }),
      (status, message) => {
        const error = new HttpException(message, status, {
          errorCode: "ORDER_FAILED",
        });
        const exposed = toGraphQLRequestError(error, false);
        expect(exposed.message).toBe(
          status < 500 ? message : "Internal server error",
        );
        expect(exposed.extensions).toEqual({
          code: "ORDER_FAILED",
          http: { status },
        });
      },
    ),
    {
      examples: [
        [499, "Client message"],
        [500, "Server details"],
      ],
    },
  );
});
