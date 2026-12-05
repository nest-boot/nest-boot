import { GraphQLError } from "graphql";

import {
  GraphQLBadUserInputError,
  GraphQLForbiddenError,
  GraphQLTooManyRequestsError,
  GraphQLUnauthenticatedError,
} from "./index.js";

describe("GraphQL error classes", () => {
  it("exposes an operation rejection error with HTTP 429", () => {
    const error = new GraphQLTooManyRequestsError();

    expect(error).toBeInstanceOf(GraphQLError);
    expect(error.name).toBe("GraphQLTooManyRequestsError");
    expect(error.message).toBe("Too Many Requests");
    expect(error.extensions).toEqual({
      code: "TOO_MANY_REQUESTS",
      http: { status: 429 },
    });
    expect(new GraphQLTooManyRequestsError("Slow down").message).toBe(
      "Slow down",
    );
  });

  it("exposes an input error with the supplied message and GraphQL code", () => {
    const error = new GraphQLBadUserInputError("Invalid page size");

    expect(error).toBeInstanceOf(GraphQLError);
    expect(error.name).toBe("GraphQLBadUserInputError");
    expect(error.message).toBe("Invalid page size");
    expect(error.extensions).toEqual({ code: "BAD_USER_INPUT" });
  });

  it.each([
    {
      ErrorClass: GraphQLForbiddenError,
      code: "FORBIDDEN",
      defaultMessage: "Forbidden",
    },
    {
      ErrorClass: GraphQLUnauthenticatedError,
      code: "UNAUTHENTICATED",
      defaultMessage: "Unauthenticated",
    },
  ])(
    "exposes a $code GraphQL error",
    ({ ErrorClass, code, defaultMessage }) => {
      const error = new ErrorClass();

      expect(error).toBeInstanceOf(GraphQLError);
      expect(error.name).toBe(ErrorClass.name);
      expect(error.message).toBe(defaultMessage);
      expect(error.extensions).toEqual({ code });
      expect(new ErrorClass("Access denied").message).toBe("Access denied");
    },
  );
});
