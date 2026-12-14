import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { isEnvTrue } from "./is-env-true.util.js";

describe("isEnvTrue", () => {
  it("should return true when the configured value is true", () => {
    expect(
      isEnvTrue(
        createConfigStub({ TEST_ENV_BOOLEAN: "true" }),
        "TEST_ENV_BOOLEAN",
      ),
    ).toBe(true);
    expect(
      isEnvTrue(
        createConfigStub({ TEST_ENV_BOOLEAN: true }),
        "TEST_ENV_BOOLEAN",
      ),
    ).toBe(true);
  });

  it.each(["false", "1", "TRUE", "", false])(
    "should return false for %s",
    (value) => {
      expect(
        isEnvTrue(
          createConfigStub({ TEST_ENV_BOOLEAN: value }),
          "TEST_ENV_BOOLEAN",
        ),
      ).toBe(false);
    },
  );

  it("should return false when the configured value is unset", () => {
    expect(isEnvTrue(createConfigStub(), "TEST_ENV_BOOLEAN")).toBe(false);
  });
});
