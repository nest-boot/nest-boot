import { HttpException, HttpStatus } from "@nestjs/common";
import * as fc from "fast-check";
import { GraphQLError } from "graphql";

import { toGraphQLRequestError } from "./to-graphql-request-error.util.js";

it("keeps explicit GraphQL headers without inferring a status from the code", () => {
  const headers = { "www-authenticate": "Bearer" };
  const error = new GraphQLError("Sign in", {
    extensions: { code: "UNAUTHENTICATED", http: { headers } },
  });
  expect(toGraphQLRequestError(error, false, [])).toBe(error);
  expect(error.extensions.http).toEqual({ headers });
});

it("preserves the Nest status while masking server messages", async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: 400, max: 599 }),
      fc.string({ maxLength: 32 }),
      (status, message) => {
        const error = new HttpException(message, status);
        const exposed = toGraphQLRequestError(error, false);
        expect(exposed.message).toBe(
          status < 500 ? message : "Internal server error",
        );
        expect(exposed.extensions).toEqual({
          code: HttpStatus[status],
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
