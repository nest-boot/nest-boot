import { createPermissionEnum } from "./create-permission-enum.util.js";

describe("createPermissionEnum", () => {
  it("preserves permission values and maps GraphQL names", () => {
    expect(
      createPermissionEnum([
        "user-api-key:read",
        "admin.user:set-roles",
        "admin.user:set-roles",
      ]),
    ).toEqual({
      USER_API_KEY__READ: {
        value: "user-api-key:read",
        description: expect.any(String),
      },
      ADMIN__USER__SET_ROLES: {
        value: "admin.user:set-roles",
        description: expect.any(String),
      },
    });
  });
  it("keeps namespaces separate from compound resource names", () => {
    const values = createPermissionEnum([
      "admin.workspace:read",
      "admin-workspace:read",
      "admin.system-account:set-roles",
    ]);
    expect(values.ADMIN__WORKSPACE__READ.value).toBe("admin.workspace:read");
    expect(values.ADMIN_WORKSPACE__READ.value).toBe("admin-workspace:read");
    expect(values.ADMIN__SYSTEM_ACCOUNT__SET_ROLES.value).toBe(
      "admin.system-account:set-roles",
    );
  });
  it.each([
    ["user-api-key:read", "user_api_key:read"],
    ["a_:b", "a:_b"],
  ])("rejects colliding permissions %s and %s", (first, second) => {
    expect(() => createPermissionEnum([first, second])).toThrow(
      "Permission enum collision",
    );
  });
});
