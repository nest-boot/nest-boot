import {
  InternalServerErrorException,
  NotFoundException,
} from "@nestjs/common";
import { GraphQLError } from "graphql";

import { createMaskError } from "./create-mask-error.util.js";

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
  "maps a wrapped field exception to $code without overriding the HTTP status",
  ({ cause, message, code }) => {
    const mask = createMaskError(false, new WeakSet());
    const error = new GraphQLError(cause.message, { cause, path: ["item"] });
    const mapped = mask(error);
    assert(mapped instanceof GraphQLError);
    expect(mapped.toJSON()).toEqual({
      path: ["item"],
      message,
      extensions: { code },
    });
  },
);

it("distinguishes explicit resolver errors from identically worded serialization failures", () => {
  const exposed = new GraphQLError("Public message");
  const mask = createMaskError(false, new WeakSet([exposed]));
  const render = (cause: GraphQLError) =>
    mask(new GraphQLError(cause.message, { path: ["item"], cause }));
  expect(render(exposed).message).toBe("Public message");
  expect(render(new GraphQLError("Public message")).message).toBe(
    "Internal server error",
  );
});
