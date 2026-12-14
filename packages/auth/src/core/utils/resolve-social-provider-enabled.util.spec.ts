import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { resolveSocialProviderEnabled } from "./resolve-social-provider-enabled.util.js";

describe("resolveSocialProviderEnabled", () => {
  it("should return false when provider enabled config is unset", () => {
    expect(resolveSocialProviderEnabled(createConfigStub(), "google")).toBe(
      false,
    );
  });

  it.each([
    ["true", true],
    [true, true],
    ["false", false],
    [false, false],
    ["1", false],
  ] as const)("should parse %s as %s", (value, expected) => {
    expect(
      resolveSocialProviderEnabled(
        createConfigStub({ AUTH_GOOGLE_ENABLED: value }),
        "google",
      ),
    ).toBe(expected);
  });
});
