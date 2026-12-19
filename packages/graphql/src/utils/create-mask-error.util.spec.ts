import {
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  NotFoundException,
} from "@nestjs/common";
import * as fc from "fast-check";
import { GraphQLError, Source } from "graphql";

import { GraphQLBadUserInputError } from "../errors/graphql-bad-user-input.error.js";
import { createMaskError } from "./create-mask-error.util.js";

it.each([
  {
    cause: new NotFoundException("Missing"),
    message: "Missing",
    code: "NOT_FOUND",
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
  expect(render(new GraphQLError("Public message"))).toMatchObject({
    message: "Internal server error",
    path: ["item"],
    extensions: { code: "INTERNAL_SERVER_ERROR" },
  });
});

it("keeps Nest status names and field paths without promoting event errors to HTTP failures", async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: 400, max: 599 }),
      fc.boolean(),
      fc.option(fc.nat(), { nil: undefined }),
      (status, debug, index) => {
        const path = index === undefined ? undefined : ["orders", index, "id"];
        const mask = createMaskError(debug, new WeakSet());
        const cause = new HttpException("Order failure", status);
        const error = new GraphQLError(cause.message, { cause, path });
        const result = mask(error);
        assert(result instanceof GraphQLError);
        expect(result.message).toBe(
          debug || status < 500 ? cause.message : "Internal server error",
        );
        expect(result.path).toEqual(path);
        expect(result.extensions.code).toBe(HttpStatus[status]);
        expect(result.extensions).not.toHaveProperty("http");
        if (!debug) {
          expect(result.extensions).not.toHaveProperty("stack");
        }
      },
    ),
  );
});

it("preserves explicit resolver messages and hides private causes at any field path", async () => {
  await fc.assert(
    fc.property(
      fc.string({ minLength: 1, maxLength: 40 }),
      fc.nat(),
      fc.boolean(),
      (detail, index, located) => {
        const path = ["orders", index];
        const cause = new Error(`private: ${detail}`);
        const exposed = new GraphQLError("Public", {
          cause,
          path: located ? path : undefined,
          extensions: { code: "BUSINESS" },
        });
        const mask = createMaskError(false, new WeakSet([exposed]));
        const publicError = located
          ? exposed
          : new GraphQLError(exposed.message, { cause: exposed, path });
        const internal = new GraphQLError(cause.message, { cause, path });
        const result = mask(publicError);
        assert(result instanceof GraphQLError);
        expect(result.toJSON()).toEqual({
          message: "Public",
          path,
          extensions: { code: "BUSINESS" },
        });
        const masked = mask(internal);
        expect(masked).toMatchObject({
          message: "Internal server error",
          path,
          extensions: { code: "INTERNAL_SERVER_ERROR" },
        });
        expect(JSON.stringify(masked)).not.toContain("private:");
      },
    ),
  );
});

it.each([undefined, new Error("private")])(
  "preserves source locations and explicit HTTP status when masking a field failure (cause=%s)",
  (cause) => {
    const mask = createMaskError(false, new WeakSet());
    const error = new GraphQLError("private", {
      cause,
      path: ["value"],
      source: new Source("{ value }"),
      positions: [2],
      extensions: { http: { status: 503 } },
    });
    expect(createMaskError(true, new WeakSet())(error).message).toBe("private");
    expect(mask(error)).toMatchObject({
      message: "Internal server error",
      locations: [{ line: 1, column: 3 }],
      extensions: { http: { status: 503 } },
      path: ["value"],
    });
  },
);

it("adds a request status without mutating the input error or overriding explicit HTTP options", () => {
  const mask = createMaskError(false, new WeakSet());
  const input = new GraphQLBadUserInputError("Invalid selection");
  expect(mask(input)).toMatchObject({
    extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
  });
  expect(input.extensions).toEqual({ code: "BAD_USER_INPUT" });
  input.extensions.http = { status: 422 };
  expect(mask(input)).toBe(input);
});

it("keeps explicit Yoga response options when masking a wrapped Nest exception", () => {
  const mask = createMaskError(false, new WeakSet());
  const http = { status: 503, headers: { "retry-after": "30" } };
  const error = new GraphQLError("private", {
    cause: new InternalServerErrorException("private"),
    extensions: { http },
  });
  expect(mask(error)).toMatchObject({
    message: "Internal server error",
    extensions: { code: "INTERNAL_SERVER_ERROR", http },
  });
});

it("defers unexpected context errors to Yoga and preserves the status for Nest failures", () => {
  const mask = createMaskError(false, new WeakSet());
  const failure = mask(new Error("private"));
  expect(JSON.stringify(failure)).not.toContain("private");
  expect(failure).toMatchObject({
    message: "Internal server error",
    extensions: { code: "INTERNAL_SERVER_ERROR" },
  });
  const invalid = new GraphQLError("Invalid document");
  expect(mask(invalid)).toBe(invalid);
  const denied = new GraphQLError("Denied", {
    extensions: { code: "FORBIDDEN" },
  });
  expect(mask(denied)).toBe(denied);
  expect(denied.extensions).toEqual({ code: "FORBIDDEN" });
  expect(mask(new NotFoundException("Missing"))).toMatchObject({
    message: "Missing",
    extensions: { code: "NOT_FOUND", http: { status: 404 } },
  });
});
