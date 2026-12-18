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
