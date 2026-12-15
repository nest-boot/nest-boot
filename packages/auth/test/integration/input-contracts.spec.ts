import { toZodSchema, type ZodClass } from "@nest-boot/validator";

import * as auth from "../../src/index.js";

describe("auth input contracts", () => {
  interface InputContract {
    name: string;
    values: Record<string, unknown>;
    required: string[];
    nullable?: string[];
  }

  const contracts: InputContract[] = [
    {
      name: "CreateSystemAccountInput",
      values: { name: "Integration", permissions: ["user:read"] },
      required: ["name"],
      nullable: ["permissions"],
    },
    {
      name: "UpdateSystemAccountInput",
      values: {
        name: "Integration",
        enabled: false,
        permissions: ["user:read"],
      },
      required: [],
      nullable: ["permissions"],
    },
    {
      name: "CreateSystemApiKeyInput",
      values: {
        systemAccountId: "account-1",
        name: "Key",
        permissions: ["user:read"],
        prefix: "sys_",
        expiresAt: new Date("2030-01-01T00:00:00Z"),
      },
      required: ["name"],
      nullable: ["systemAccountId", "permissions", "expiresAt"],
    },
    {
      name: "UpdateSystemApiKeyInput",
      values: {
        name: "Key",
        permissions: ["user:read"],
        expiresAt: new Date("2030-01-01T00:00:00Z"),
      },
      required: [],
      nullable: ["permissions", "expiresAt"],
    },
    {
      name: "AddWorkspaceMemberInput",
      values: {
        email: "member@example.com",
        type: "USER",
        name: "Account",
        roles: ["member"],
        permissions: ["workspace:read"],
      },
      required: [],
      nullable: ["email"],
    },
    {
      name: "AuthChangeEmailInput",
      values: { newEmail: "new@example.com", callbackURL: "/profile" },
      required: ["newEmail"],
    },
    {
      name: "AuthChangePasswordInput",
      values: {
        currentPassword: " old ",
        newPassword: " new ",
        revokeOtherSessions: false,
      },
      required: ["currentPassword", "newPassword"],
    },
    {
      name: "AuthDeleteUserInput",
      values: { callbackURL: "/goodbye", password: " secret ", token: "token" },
      required: [],
    },
    {
      name: "AuthLinkSocialAccountInput",
      values: {
        provider: "custom-provider",
        callbackURL: "/profile",
        errorCallbackURL: "/error",
        scopes: ["custom:Scope"],
        loginHint: "login",
      },
      required: ["provider"],
    },
    {
      name: "AuthRequestPasswordResetInput",
      values: { email: "user@example.com", redirectTo: "/reset" },
      required: ["email"],
    },
    {
      name: "AuthResetPasswordInput",
      values: { newPassword: " pass ", token: "token" },
      required: ["newPassword", "token"],
    },
    {
      name: "AuthSendVerificationEmailInput",
      values: { email: "user@example.com", callbackURL: "/verified" },
      required: ["email"],
    },
    {
      name: "AuthSignInInput",
      values: {
        email: "user@example.com",
        password: "pass",
        callbackURL: "/app",
        rememberMe: false,
      },
      required: ["email", "password"],
    },
    {
      name: "AuthSignInSocialInput",
      values: {
        provider: "custom-provider",
        callbackURL: "/app",
        newUserCallbackURL: "/new",
        errorCallbackURL: "/error",
        scopes: ["custom:Scope"],
        requestSignUp: false,
        loginHint: "login",
      },
      required: ["provider"],
    },
    {
      name: "AuthSignUpInput",
      values: {
        name: "User",
        email: "user@example.com",
        password: "pass",
        image: "/avatar.png",
        callbackURL: "/app",
        rememberMe: false,
      },
      required: ["name", "email", "password"],
    },
    {
      name: "AuthUpdateUserInput",
      values: {
        name: "User",
        image: "/avatar.png",
        language: "ja",
        timezone: "Asia/Singapore",
      },
      required: [],
      nullable: ["image"],
    },
    {
      name: "BanUserInput",
      values: { reason: "Reason", expiresIn: 1 },
      required: [],
    },
    {
      name: "CreateUserApiKeyInput",
      values: {
        name: "Key",
        expiresAt: new Date("2030-01-01T00:00:00Z"),
        prefix: "sk-",
        permissions: ["Custom:Read"],
      },
      required: ["name"],
      nullable: ["expiresAt", "permissions"],
    },
    {
      name: "CreateWorkspaceApiKeyInput",
      values: {
        memberId: "123",
        name: "Key",
        expiresAt: new Date("2030-01-01T00:00:00Z"),
        prefix: "sk-",
        permissions: ["Custom:Read"],
      },
      required: ["name"],
      nullable: ["memberId", "expiresAt", "permissions"],
    },
    {
      name: "CreateWorkspaceInvitationInput",
      values: {
        email: "user@example.com",
        roles: ["CustomRole"],
        expiresIn: 1,
      },
      required: ["email", "roles"],
    },
    {
      name: "CreateUserInput",
      values: {
        email: "user@example.com",
        name: "User",
        password: "pass",
        roles: ["CustomRole"],
        permissions: ["Custom:Read"],
      },
      required: ["email", "name", "password"],
    },
    {
      name: "CreateWorkspaceInput",
      values: {
        name: "Workspace",
        slug: "workspace",
        language: "en",
        timezone: "UTC",
      },
      required: ["name"],
    },
    {
      name: "SetWorkspaceMemberPermissionsInput",
      values: { permissions: [] },
      required: ["permissions"],
    },
    {
      name: "SetWorkspaceMemberRolesInput",
      values: { roles: ["CustomRole"] },
      required: ["roles"],
    },
    {
      name: "SetUserPasswordInput",
      values: { password: "pass" },
      required: ["password"],
    },
    {
      name: "SetUserPermissionsInput",
      values: { permissions: [] },
      required: ["permissions"],
    },
    { name: "SetUserRolesInput", values: { roles: [] }, required: ["roles"] },
    {
      name: "UpdateUserApiKeyInput",
      values: {
        name: "Key",
        expiresAt: new Date("2030-01-01T00:00:00Z"),
        permissions: [],
      },
      required: [],
      nullable: ["expiresAt", "permissions"],
    },
    {
      name: "UpdateWorkspaceApiKeyInput",
      values: {
        name: "Key",
        expiresAt: new Date("2030-01-01T00:00:00Z"),
        permissions: [],
      },
      required: [],
      nullable: ["expiresAt", "permissions"],
    },
    {
      name: "UpdateWorkspaceMemberInput",
      values: {
        name: "WorkspaceMember",
        email: "member@example.com",
        status: "ACTIVE",
      },
      required: [],
      nullable: ["email"],
    },
    {
      name: "UpdateUserInput",
      values: {
        email: "user@example.com",
        emailVerified: false,
        name: "User",
        image: "/avatar.png",
      },
      required: [],
      nullable: ["image"],
    },
    {
      name: "UpdateWorkspaceInput",
      values: {
        name: "Workspace",
        slug: "workspace",
        language: "zh",
        timezone: "America/Los_Angeles",
      },
      required: [],
    },
    { name: "UserIdInput", values: { id: "opaque-id" }, required: ["id"] },
  ];

  const inputs = Object.fromEntries(
    Object.entries(auth).filter(
      ([name, value]) => name.endsWith("Input") && typeof value === "function",
    ),
  ) as Record<string, ZodClass>;

  it("covers every exported Input", () => {
    expect(contracts.map(({ name }) => name).sort()).toEqual(
      Object.keys(inputs).sort(),
    );
  });

  it.each(contracts)(
    "$name preserves fields and enforces omission/null semantics",
    ({ name, values, required, nullable = [] }) => {
      const schema = toZodSchema(inputs[name]);
      expect(Object.keys(schema.shape).sort()).toEqual(
        Object.keys(values).sort(),
      );
      expect(schema.parse(values)).toEqual(values);
      for (const field of Object.keys(values)) {
        const omitted = Object.fromEntries(
          Object.entries(values).filter(([key]) => key !== field),
        );
        expect(
          schema.safeParse(omitted).success,
          `${name}.${field} omission`,
        ).toBe(!required.includes(field));
        expect(
          schema.safeParse({ ...values, [field]: null }).success,
          `${name}.${field} null`,
        ).toBe(nullable.includes(field));
      }
    },
  );

  it.each([
    ["BanUserInput", "expiresIn", { expiresIn: 0 }],
    ["BanUserInput", "expiresIn", { expiresIn: 1.5 }],
    ["SetUserPermissionsInput", "permissions", { permissions: "user:read" }],
    ["CreateUserApiKeyInput", "name", { name: "x".repeat(256) }],
    ["CreateUserApiKeyInput", "prefix", { name: "Key", prefix: "" }],
    [
      "CreateUserApiKeyInput",
      "expiresAt",
      { name: "Key", expiresAt: "2030-01-01" },
    ],
    [
      "CreateUserApiKeyInput",
      "permissions",
      { name: "Key", permissions: [null] },
    ],
    [
      "AuthLinkSocialAccountInput",
      "scopes",
      { provider: "github", scopes: [1] },
    ],
    [
      "AuthSignInSocialInput",
      "scopes",
      { provider: "github", scopes: "email" },
    ],
    ["AddWorkspaceMemberInput", "email", { email: "not-an-email" }],
    [
      "CreateWorkspaceInvitationInput",
      "roles",
      { email: "member@example.com", roles: [] },
    ],
    ["UpdateWorkspaceMemberInput", "status", { status: "invalid" }],
    ["UpdateWorkspaceMemberInput", "name", { name: "" }],
  ] as const)("%s rejects invalid %s (%#)", (name, field, values) => {
    const result = toZodSchema(inputs[name]).safeParse(values);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({ path: expect.arrayContaining([field]) }),
    );
  });

  const user = { name: "Alice", email: "alice@example.com" };
  for (const [Input, field, values] of [
    [auth.CreateUserInput, "password", user],
    [auth.SetUserPasswordInput, "password", {}],
    [
      auth.AuthChangePasswordInput,
      "newPassword",
      { currentPassword: "current-password" },
    ],
    [auth.AuthResetPasswordInput, "newPassword", { token: "reset-token" }],
    [auth.AuthSignUpInput, "password", user],
  ] as const) {
    const schema = toZodSchema<object>(Input);
    it(`${Input.name} defers password length to the configured auth policy`, () => {
      const input = Object.assign(new Input(), values, { [field]: "123456" });
      expect(schema.safeParse(input).success).toBe(true);
    });
    it(`${Input.name} requires a string password`, () => {
      const input = Object.assign(new Input(), values, { [field]: 123456 });
      expect(schema.safeParse(input).error?.issues).toEqual([
        expect.objectContaining({
          path: [field],
          code: "invalid_type",
          expected: "string",
        }),
      ]);
    });
  }

  it("rejects blank and oversized display names consistently", () => {
    for (const { name, values } of contracts.filter(
      ({ values }) => "name" in values,
    )) {
      const schema = toZodSchema(inputs[name]);
      for (const invalid of ["", " \n\t ", "x".repeat(256)]) {
        expect(
          schema.safeParse({ ...values, name: invalid }).success,
          name,
        ).toBe(false);
      }
      expect(schema.parse({ ...values, name: "  Name  " })).toMatchObject({
        name: "Name",
      });
    }
  });

  it("validates the lowercase format for workspace slugs", () => {
    const workspace = toZodSchema(auth.CreateWorkspaceInput);
    for (const identifier of [
      "ab",
      "x".repeat(31),
      "42",
      "42alice",
      "Acme-2",
      "acme-TEAM",
      "acme--team",
      "acme-",
      "alice_team",
      "alice/team",
      "Kelvin",
    ]) {
      expect(
        workspace.safeParse({ name: "Acme", slug: identifier }).success,
      ).toBe(false);
    }
    for (const identifier of [" acme-2 ", "abc", "x".repeat(30)]) {
      const normalized = identifier.trim();
      expect(workspace.parse({ name: "Acme", slug: identifier })).toEqual({
        name: "Acme",
        slug: normalized,
      });
    }
  });

  it("rejects stored strings exceeding the database limits", () => {
    const longEmail = `user@${"a".repeat(63)}.${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(63)}.com`;
    for (const { name, values } of contracts) {
      const schema = toZodSchema(inputs[name]);
      for (const field of ["email", "newEmail", "image", "reason"].filter(
        (field) => field in values,
      )) {
        const invalid = field.toLowerCase().includes("email")
          ? longEmail
          : "x".repeat(256);
        expect(
          schema.safeParse({ ...values, [field]: invalid }).success,
          `${name}.${field}`,
        ).toBe(false);
      }
    }
  });

  it("validates API-key prefixes before the Service", () => {
    for (const input of [
      auth.CreateUserApiKeyInput,
      auth.CreateWorkspaceApiKeyInput,
    ]) {
      const schema = toZodSchema(input);
      for (const prefix of [
        "1key",
        "UPPER",
        "-leading-dash",
        "_leading-underscore",
        "trailing\n",
        "a".repeat(33),
      ]) {
        expect(schema.safeParse({ name: "Key", prefix }).success, prefix).toBe(
          false,
        );
      }
      for (const prefix of ["a1", "sk-", "user_", "ws_"]) {
        expect(schema.parse({ name: "Key", prefix })).toEqual({
          name: "Key",
          prefix,
        });
      }
    }
  });
});
