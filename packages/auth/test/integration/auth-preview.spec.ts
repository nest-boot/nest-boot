import { GraphQLModule, GraphQLSchemaHost } from "@nest-boot/graphql";
import { MailerModule } from "@nest-boot/mailer";
import { RequestContextModule } from "@nest-boot/request-context";
import { Test } from "@nestjs/testing";
import { isEnumType } from "graphql";

import { AuthModule } from "../../src/auth.module.js";

vi.mock("@nest-boot/database", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@nest-boot/database")>()),
  DatabaseModule: {
    forFeature: () => ({ module: class TestDatabaseModule {} }),
    forFeatureAsync: () => ({ module: class TestDatabaseModule {} }),
  },
}));

it("builds the selected Auth schema in preview without resolving runtime options", async () => {
  const useFactory = vi.fn(() => ({ baseURL: "https://app.example" }));
  const moduleRef = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot(),
      AuthModule.forRootAsync({
        features: {
          user: { roles: { reviewer: [] } },
          workspace: { enabled: true, permissions: ["report:read"] },
          apiKey: { workspace: { enabled: true } },
          oauthProvider: { enabled: true, allowedPermissions: ["report:read"] },
        },
        useFactory,
      }),
    ],
  })
    // Preview skips the constructors that initialize these modules' shutdown hooks.
    .useMocker(() => ({}))
    .overrideModule(MailerModule)
    .useModule(class TestMailerModule {})
    .overrideModule(RequestContextModule)
    .useModule(class TestRequestContextModule {})
    .compile({ preview: true });
  try {
    await moduleRef.init();
    expect(useFactory).not.toHaveBeenCalled();
    const schema = moduleRef.get(GraphQLSchemaHost).schema;
    const role = schema.getType("UserRole");
    assert(isEnumType(role));
    expect(role.coerceOutputValue("reviewer")).toBe("REVIEWER");
    for (const name of [
      "WorkspacePermission",
      "WorkspaceApiKeyPermission",
      "OAuthScope",
    ]) {
      const permission = schema.getType(name);
      assert(isEnumType(permission));
      expect(permission.coerceOutputValue("report:read")).toBe("REPORT__READ");
    }
    expect(schema.getType("SystemAccountPermission")).toBeUndefined();
  } finally {
    await moduleRef.close();
  }
});
