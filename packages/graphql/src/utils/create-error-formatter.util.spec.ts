import {
  InternalServerErrorException,
  NotFoundException,
} from "@nestjs/common";
import { GraphQLError, type GraphQLFormattedError } from "graphql";

import { createErrorFormatter } from "./create-error-formatter.util.js";

describe("createErrorFormatter", () => {
  it.each([
    {
      cause: new NotFoundException("Missing", { errorCode: "ITEM_MISSING" }),
      message: "Missing",
      code: "ITEM_MISSING",
    },
    {
      cause: new InternalServerErrorException("private details"),
      message: "Internal server error",
      code: "INTERNAL_SERVER_ERROR",
    },
  ])(
    "maps HTTP exceptions to $code before the application formatter",
    ({ cause, message, code }) => {
      const original = new GraphQLError(cause.message, {
        cause,
        path: ["item"],
      });
      const formatError = vi.fn((error: GraphQLFormattedError) => ({
        ...error,
        message: "Custom message",
      }));
      const format = createErrorFormatter(
        { debug: false, formatError },
        new WeakSet(),
      );

      expect(format(original.toJSON(), original).message).toBe(
        "Custom message",
      );
      expect(formatError).toHaveBeenCalledOnce();
      expect(formatError).toHaveBeenCalledWith(
        {
          path: ["item"],
          message,
          extensions: { code },
        },
        original,
      );
    },
  );

  it("only exposes an uncoded GraphQL error marked by this resolver boundary", () => {
    const exposed = new GraphQLError("Public message");
    const format = createErrorFormatter(
      { debug: false },
      new WeakSet([exposed]),
    );
    const render = (cause: GraphQLError) => {
      const wrapped = new GraphQLError(cause.message, {
        path: ["item"],
        cause,
      });
      return format(wrapped.toJSON(), wrapped);
    };
    expect(render(exposed).message).toBe("Public message");
    expect(render(new GraphQLError("Public message")).message).toBe(
      "Internal server error",
    );
  });

  it("keeps validation errors separate from resolver HTTP errors", () => {
    const format = createErrorFormatter({ debug: false }, new WeakSet());
    const original = new GraphQLError("Invalid argument", {
      extensions: { code: "BAD_USER_INPUT" },
      cause: new NotFoundException("private details"),
    });
    expect(format(original.toJSON(), original)).toEqual(original.toJSON());
  });
});
