import { expectTypeOf } from "vitest";

import type { WorkspaceApiKeyConnection } from "../../src/api-key/dtos/workspace-api-key.connection.js";
import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { SystemApiKey } from "../../src/api-key/entities/system-api-key.entity.js";
import { UserApiKey } from "../../src/api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../src/api-key/entities/workspace-api-key.entity.js";
import type { ApiKeyService } from "../../src/api-key/services/api-key.service.js";
import type { SystemApiKeyService } from "../../src/api-key/services/system-api-key.service.js";
import type { UserApiKeyService } from "../../src/api-key/services/user-api-key.service.js";
import type { WorkspaceApiKeyService } from "../../src/api-key/services/workspace-api-key.service.js";
import type { ApiKeyRecord } from "../../src/api-key/types/api-key-record.type.js";
import { getCurrentAccessCredential } from "../../src/common/utils/get-current-access-credential.util.js";
import type { AccountService } from "../../src/core/services/account.service.js";
import type { SessionService } from "../../src/core/services/session.service.js";

describe("Credential-free query result types", () => {
  it("narrows the current credential by kind while keeping persistence fields private", () => {
    const credential = getCurrentAccessCredential();
    if (!credential || "clientId" in credential) {
      return;
    }
    expectTypeOf(credential).toEqualTypeOf<ApiKeyRecord>();
    expectTypeOf(credential).not.toHaveProperty("key");
    expectTypeOf(credential).not.toHaveProperty("searchableName");
    switch (credential.kind) {
      case "user":
        expectTypeOf(credential).toEqualTypeOf<ApiKeyRecord<UserApiKey>>();
        expectTypeOf(credential.user).not.toBeNullable();
        break;
      case "workspace_member":
        expectTypeOf(credential).toEqualTypeOf<ApiKeyRecord<WorkspaceApiKey>>();
        expectTypeOf(credential.member).not.toBeNullable();
        break;
      case "system_account":
        expectTypeOf(credential).toEqualTypeOf<ApiKeyRecord<SystemApiKey>>();
        expectTypeOf(credential.systemAccount).not.toBeNullable();
        break;
    }
  });

  it("omits session tokens and account credentials from list result types", () => {
    type SessionNode = Awaited<
      ReturnType<SessionService["getSessionConnectionByUser"]>
    >["edges"][number]["node"];
    type AccountNode = Awaited<
      ReturnType<AccountService["getAccountConnectionByUser"]>
    >["edges"][number]["node"];
    expectTypeOf<SessionNode>().not.toHaveProperty("token");
    expectTypeOf<AccountNode>().not.toHaveProperty("password");
    expectTypeOf<AccountNode>().not.toHaveProperty("accessToken");
    expectTypeOf<AccountNode>().not.toHaveProperty("refreshToken");
    expectTypeOf<AccountNode>().not.toHaveProperty("idToken");
  });

  it("omits credential hashes from user-key reads and mutations", () => {
    type Service = UserApiKeyService;
    type Result = ApiKeyRecord<UserApiKey>;
    expectTypeOf<
      Awaited<ReturnType<Service["getUserApiKey"]>>
    >().toEqualTypeOf<Result | null>();
    expectTypeOf<
      Awaited<ReturnType<Service["updateUserApiKey"]>>
    >().toEqualTypeOf<Result>();
    expectTypeOf<
      Awaited<ReturnType<Service["revokeUserApiKey"]>>
    >().toEqualTypeOf<Result>();
    expectTypeOf<
      Awaited<
        ReturnType<Service["getUserApiKeyConnection"]>
      >["edges"][number]["node"]
    >().toEqualTypeOf<Result>();
    expectTypeOf<Result>().not.toHaveProperty("key");
    expectTypeOf<Result["user"]>().toEqualTypeOf<UserApiKey["user"]>();
  });

  it("omits credential hashes from workspace_member-key reads and mutations", () => {
    expectTypeOf<
      WorkspaceApiKeyConnection["edges"][number]["node"]
    >().not.toBeAny();
    type Service = WorkspaceApiKeyService;
    type Result = ApiKeyRecord<WorkspaceApiKey>;
    expectTypeOf<
      Awaited<ReturnType<Service["getWorkspaceApiKey"]>>
    >().toEqualTypeOf<Result | null>();
    expectTypeOf<
      Awaited<ReturnType<Service["updateWorkspaceApiKey"]>>
    >().toEqualTypeOf<Result>();
    expectTypeOf<
      Awaited<ReturnType<Service["revokeWorkspaceApiKey"]>>
    >().toEqualTypeOf<Result>();
    expectTypeOf<
      Awaited<
        ReturnType<Service["getWorkspaceApiKeyConnection"]>
      >["edges"][number]["node"]
    >().toEqualTypeOf<Result>();
    expectTypeOf<Result>().not.toHaveProperty("key");
    expectTypeOf<Result["member"]>().toEqualTypeOf<WorkspaceApiKey["member"]>();
    expectTypeOf<Result["member"]>().not.toBeNullable();
  });

  it("omits hashes from system-key management results and retains the system owner", () => {
    type Service = SystemApiKeyService;
    type Result = ApiKeyRecord<SystemApiKey>;
    expectTypeOf<
      Awaited<ReturnType<Service["getSystemApiKey"]>>
    >().toEqualTypeOf<Result | null>();
    expectTypeOf<
      Awaited<ReturnType<Service["updateSystemApiKey"]>>
    >().toEqualTypeOf<Result>();
    expectTypeOf<
      Awaited<ReturnType<Service["revokeSystemApiKey"]>>
    >().toEqualTypeOf<Result>();
    expectTypeOf<
      Awaited<
        ReturnType<Service["getSystemApiKeyConnection"]>
      >["edges"][number]["node"]
    >().toEqualTypeOf<Result>();
    expectTypeOf<Result>().not.toHaveProperty("key");
    expectTypeOf<Result["systemAccount"]>().not.toBeNullable();
  });

  it("returns the same entity shape without hashes for all three creation paths", () => {
    expectTypeOf<
      Parameters<ApiKeyService["update"]>[0]
    >().toEqualTypeOf<ApiKeyRecord>();
    expectTypeOf<ApiKeyRecord>().not.toHaveProperty("key");
    expectTypeOf<ApiKey>().toHaveProperty("key");
    expectTypeOf<
      Awaited<ReturnType<UserApiKeyService["createUserApiKey"]>>["entity"]
    >().toEqualTypeOf<ApiKeyRecord<UserApiKey>>();
    expectTypeOf<
      Awaited<
        ReturnType<WorkspaceApiKeyService["createWorkspaceApiKey"]>
      >["entity"]
    >().toEqualTypeOf<ApiKeyRecord<WorkspaceApiKey>>();
    expectTypeOf<
      Awaited<ReturnType<SystemApiKeyService["createSystemApiKey"]>>["entity"]
    >().toEqualTypeOf<ApiKeyRecord<SystemApiKey>>();
  });
});
