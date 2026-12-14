import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { resolveEmailAndPasswordOptions } from "./resolve-email-and-password-options.util.js";

describe("resolveEmailAndPasswordOptions", () => {
  it("enables email auth with default password length bounds when AUTH_EMAIL_ENABLED is unset", () => {
    expect(resolveEmailAndPasswordOptions(createConfigStub(), false)).toEqual({
      disableSignUp: false,
      enabled: true,
      maxPasswordLength: 128,
      minPasswordLength: 8,
      requireEmailVerification: true,
    });
  });

  it("enables email auth when AUTH_EMAIL_ENABLED is true and disables when false", () => {
    expect(
      resolveEmailAndPasswordOptions(
        createConfigStub({ AUTH_EMAIL_ENABLED: "true" }),
        false,
      ),
    ).toMatchObject({
      disableSignUp: false,
      enabled: true,
      requireEmailVerification: true,
    });

    expect(
      resolveEmailAndPasswordOptions(
        createConfigStub({ AUTH_EMAIL_ENABLED: "false" }),
        false,
      ),
    ).toMatchObject({
      disableSignUp: false,
      enabled: false,
      requireEmailVerification: true,
    });
  });

  it("disables sign-up when global or email disable flags are true", () => {
    expect(
      resolveEmailAndPasswordOptions(
        createConfigStub({ AUTH_EMAIL_DISABLE_SIGN_UP: "true" }),
        false,
      ),
    ).toMatchObject({
      disableSignUp: true,
      enabled: true,
    });

    expect(
      resolveEmailAndPasswordOptions(createConfigStub(), true),
    ).toMatchObject({
      disableSignUp: true,
      enabled: true,
    });
  });

  it("merges explicit email auth options and preserves explicit opt-outs", () => {
    expect(
      resolveEmailAndPasswordOptions(
        createConfigStub({ AUTH_EMAIL_DISABLE_SIGN_UP: "true" }),
        false,
        {
          enabled: true,
          maxPasswordLength: 64,
          minPasswordLength: 6,
        },
      ),
    ).toEqual({
      disableSignUp: true,
      enabled: true,
      maxPasswordLength: 64,
      minPasswordLength: 6,
      requireEmailVerification: true,
    });

    expect(
      resolveEmailAndPasswordOptions(createConfigStub(), false, {
        disableSignUp: true,
        enabled: false,
        requireEmailVerification: false,
      }),
    ).toMatchObject({
      disableSignUp: true,
      enabled: false,
      requireEmailVerification: false,
    });
  });

  it.each([
    ["true", false, true],
    ["false", true, false],
  ])(
    "uses AUTH_EMAIL_REQUIRE_VERIFICATION=%s over explicit options",
    (envValue, configuredValue, expectedValue) => {
      expect(
        resolveEmailAndPasswordOptions(
          createConfigStub({ AUTH_EMAIL_REQUIRE_VERIFICATION: envValue }),
          false,
          {
            enabled: true,
            requireEmailVerification: configuredValue,
          },
        ),
      ).toMatchObject({
        requireEmailVerification: expectedValue,
      });
    },
  );
});
