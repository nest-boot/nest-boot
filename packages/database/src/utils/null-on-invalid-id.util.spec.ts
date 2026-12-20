import { nullOnInvalidId } from "./null-on-invalid-id.util.js";

it.each(["22P02", "22003", "22021"])(
  "treats rejected input (%s) as a missing ID",
  (code) => {
    expect(nullOnInvalidId(Object.assign(new Error(), { code }))).toBeNull();
  },
);

it("propagates unrelated database failures", () => {
  const denied = Object.assign(new Error("permission denied"), {
    code: "42501",
  });
  expect(() => nullOnInvalidId(denied)).toThrow(denied);
});

it("rethrows non-driver objects even if their code resembles a SQLSTATE", () => {
  const unrelated = { code: "22P02" };
  expect(() => nullOnInvalidId(unrelated)).toThrow(unrelated);
});
