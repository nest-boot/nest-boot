import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { resolveOidcPrompt } from "./resolve-oidc-prompt.util.js";

describe("resolveOidcPrompt", () => {
  it("should return undefined when AUTH_OIDC_PROMPT is unset", () => {
    expect(resolveOidcPrompt(createConfigStub())).toBeUndefined();
  });

  it.each([
    "none",
    "login",
    "create",
    "consent",
    "select_account",
    "select_account consent",
    "login consent",
  ])("should return supported prompt %s", (prompt) => {
    expect(
      resolveOidcPrompt(createConfigStub({ AUTH_OIDC_PROMPT: prompt })),
    ).toBe(prompt);
  });

  it("should reject unsupported prompt values", () => {
    expect(() =>
      resolveOidcPrompt(createConfigStub({ AUTH_OIDC_PROMPT: "invalid" })),
    ).toThrow("AUTH_OIDC_PROMPT");
  });
});
