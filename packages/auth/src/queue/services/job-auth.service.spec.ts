import { EntityManager } from "@mikro-orm/core";
import { DatabaseSession } from "@nest-boot/database";
import type { JobHeaders } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import * as fc from "fast-check";

import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { SystemApiKey } from "../../api-key/entities/system-api-key.entity.js";
import { UserApiKey } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../api-key/entities/workspace-api-key.entity.js";
import { ApiKeyAuthenticationService } from "../../api-key/services/api-key-authentication.service.js";
import { User } from "../../core/entities/user.entity.js";
import { UserRepository } from "../../core/repositories/user.repository.js";
import { AuthContextService } from "../../core/services/auth-context.service.js";
import { OAUTH_GRANT } from "../../oauth-provider/constants/oauth-provider.constants.js";
import { OAuthGrantService } from "../../oauth-provider/services/oauth-grant.service.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceRepository } from "../../workspace/repositories/workspace.repository.js";
import { WorkspaceMemberRepository } from "../../workspace/repositories/workspace-member.repository.js";
import { isJobSubmitter } from "../utils/is-job-submitter.util.js";
import { JobAuthService } from "./job-auth.service.js";

describe("job authorization", () => {
  const initialize = vi.fn();
  const clear = vi.fn();
  const findUser = vi.fn();
  const findWorkspace = vi.fn();
  const resolve = vi.fn();
  const restore = vi.fn();
  const findOne = vi.fn();
  let module: TestingModule;
  let service: JobAuthService;
  const user = Object.assign(new User(), { id: "u1" });
  const workspace = Object.assign(new Workspace(), { id: "w1" });
  const member = Object.assign(new WorkspaceMember(), { id: "m1" });
  const actor = {
    "auth-user-id": user.id,
    "auth-workspace-id": workspace.id,
    "auth-workspace-member-id": member.id,
  };
  const key = Object.assign(new WorkspaceApiKey(), {
    id: "k1",
    permissions: ["report:read"],
  });
  const identity = {
    user,
    member,
    selectedWorkspace: workspace,
    session: null,
  };

  /**
   * @param apiKeys - API key feature provider, null when disabled.
   * @returns The isolated authentication module.
   */
  function createModule(apiKeys: { restore: typeof restore } | null) {
    return Test.createTestingModule({
      providers: [
        JobAuthService,
        { provide: WorkspaceMemberRepository, useValue: { findOne } },
        { provide: UserRepository, useValue: { findOne: findUser } },
        { provide: WorkspaceRepository, useValue: { findOne: findWorkspace } },
        { provide: AuthContextService, useValue: { initialize, clear } },
        { provide: ApiKeyAuthenticationService, useValue: apiKeys },
        { provide: OAuthGrantService, useValue: { resolve } },
      ],
    }).compile();
  }

  beforeAll(async () => {
    module = await createModule({ restore });
    service = module.get(JobAuthService);
  });
  afterAll(async () => {
    await module.close();
  });
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("starts the worker database session as anonymous until identity is verified", async () => {
    await RequestContext.run(
      () => {
        service.prepareSession();
        expect(DatabaseSession.forFork()).toMatchObject({
          role: "anonymous",
          variables: { "app.auth.user.id": "", "app.auth.workspace.id": "" },
        });
      },
      { type: "queue" },
    );
  });

  it("selects only Auth headers from mixed submission metadata", () => {
    const metadata = {
      "trace-id": "request",
      timezone: "+08:00",
      authorization: "unrelated",
    };
    expect(service.select(metadata)).toBeUndefined();
    expect(service.select({ ...metadata, ...actor })).toEqual(actor);
  });

  it("matches single-scope receipts without accepting a partial credential", async () => {
    const owner = { "auth-user-id": user.id };
    const scope = { "auth-workspace-id": workspace.id };
    expect(isJobSubmitter(owner)).toBe(false);
    await RequestContext.run(
      () => {
        expect(isJobSubmitter(owner)).toBe(false);
        expect(() => service.capture()).toThrow(ForbiddenException);

        RequestContext.set(User, user);
        expect(isJobSubmitter(owner)).toBe(true);
        expect(isJobSubmitter({ "auth-user-id": "another-user" })).toBe(false);
        expect(isJobSubmitter(scope)).toBe(false);
        expect(isJobSubmitter({ ...owner, "auth-api-key-id": key.id })).toBe(
          false,
        );
        expect(service.capture()).toEqual(owner);
        RequestContext.set(ApiKey, personalKey);
        expect(isJobSubmitter(owner)).toBe(false);
        expect(service.capture()).toEqual({
          ...owner,
          "auth-api-key-id": personalKey.id,
        });
        expect(isJobSubmitter(service.capture())).toBe(true);
      },
      { type: "http" },
    );
  });

  it("captures only the actor and the active credential reference", async () => {
    await RequestContext.run(
      () => {
        RequestContext.set(Workspace, workspace);
        RequestContext.set(WorkspaceMember, member);
        RequestContext.set(User, user);
        expect(service.capture()).toStrictEqual(actor);
        expect(isJobSubmitter(actor)).toBe(true);
        RequestContext.set(ApiKey, key);
        expect(isJobSubmitter(actor)).toBe(false);
        expect(service.capture()).toStrictEqual({
          ...actor,
          "auth-api-key-id": key.id,
        });
        RequestContext.delete(User);
        expect(service.capture()).toStrictEqual({
          "auth-workspace-id": workspace.id,
          "auth-workspace-member-id": member.id,
          "auth-api-key-id": key.id,
        });
        RequestContext.set(User, user);
        RequestContext.delete(ApiKey);
        RequestContext.set(OAUTH_GRANT, {
          accessTokenId: "oauth1",
          clientId: "client",
          memberId: member.id,
          permissions: ["report:read"],
        });
        expect(service.capture()).toStrictEqual({
          ...actor,
          "auth-oauth-access-token-id": "oauth1",
        });
      },
      { type: "http" },
    );
  });

  it("rejects incomplete membership, anonymous requests and worker forwarding", async () => {
    expect(() => service.capture()).toThrow(ForbiddenException);
    await RequestContext.run(
      () => {
        RequestContext.set(User, user);
        RequestContext.set(Workspace, workspace);
        expect(() => service.capture()).toThrow(ForbiddenException);
        RequestContext.delete(Workspace);
        RequestContext.set(WorkspaceMember, member);
        expect(() => service.capture()).toThrow(ForbiddenException);
      },
      { type: "http" },
    );
    await RequestContext.run(
      () => {
        RequestContext.set(User, user);
        expect(() => service.capture()).toThrow(ForbiddenException);
      },
      { type: "queue" },
    );
  });

  it("restores a credential only for its exact user, workspace and member", async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom("oauth", "member-key", "service-key"),
        fc.uuid(),
        fc.uuid(),
        fc.uuid(),
        async (kind, userId, workspaceId, workspaceMemberId) => {
          const user = kind === "service-key" ? null : { id: userId };
          const member = { id: workspaceMemberId };
          const workspace = { id: workspaceId };
          const actor = {
            user,
            member,
            selectedWorkspace: workspace,
            session: null,
          };
          const credential: JobHeaders =
            kind === "oauth"
              ? { "auth-oauth-access-token-id": "grant" }
              : { "auth-api-key-id": key.id };
          const auth: JobHeaders = {
            ...(user && { "auth-user-id": user.id }),
            "auth-workspace-id": workspaceId,
            "auth-workspace-member-id": workspaceMemberId,
            ...credential,
          };
          const live =
            kind === "oauth"
              ? { ...actor, oauthGrant: { accessTokenId: "grant" } }
              : { ...actor, apiKey: key };
          restore
            .mockReset()
            .mockResolvedValue({ user, member, workspace, apiKey: key });
          resolve.mockReset().mockResolvedValue({ identity: live });
          initialize.mockClear();
          await RequestContext.run(
            async () => {
              for (const field of [
                "auth-user-id",
                "auth-workspace-id",
                "auth-workspace-member-id",
              ]) {
                await expect(
                  service.restore({ ...auth, [field]: "different" }),
                ).rejects.toThrow(UnauthorizedException);
              }
              expect(initialize).not.toHaveBeenCalled();
              await service.restore(auth);
              expect(initialize).toHaveBeenCalledExactlyOnceWith(live);
              if (kind === "oauth") {
                expect(resolve).toHaveBeenCalledWith({ id: "grant" });
                expect(restore).not.toHaveBeenCalled();
              } else {
                expect(restore).toHaveBeenCalledWith(key.id);
                expect(resolve).not.toHaveBeenCalled();
              }
            },
            { type: "queue" },
          );
        },
      ),
      { numRuns: 20 },
    );
  });

  it("rejects conflicting credentials before looking up either identity", async () => {
    await expect(
      service.restore({
        ...actor,
        "auth-api-key-id": "key",
        "auth-oauth-access-token-id": "token",
      }),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      service.restore({
        "auth-user-id": user.id,
        "auth-system-account-id": "system",
        "auth-api-key-id": "key",
      }),
    ).rejects.toThrow(UnauthorizedException);
    expect(resolve).not.toHaveBeenCalled();
    expect(restore).not.toHaveBeenCalled();
  });

  it("rejects incomplete session identifiers before querying membership", async () => {
    for (const field of [
      "auth-user-id",
      "auth-workspace-id",
      "auth-workspace-member-id",
    ]) {
      await expect(
        service.restore(
          Object.fromEntries(
            Object.entries(actor).filter(([name]) => name !== field),
          ),
        ),
      ).rejects.toThrow(UnauthorizedException);
    }
    expect(findOne).not.toHaveBeenCalled();
    expect(initialize).not.toHaveBeenCalled();
  });

  it("rejects submitted API keys when the API key feature is disabled", async () => {
    const disabled = await createModule(null);
    try {
      await expect(
        disabled
          .get(JobAuthService)
          .restore({ ...actor, "auth-api-key-id": key.id }),
      ).rejects.toThrow(UnauthorizedException);
      expect(initialize).not.toHaveBeenCalled();
    } finally {
      await disabled.close();
    }
  });

  it("rejects revoked grants and invalid keys without falling back to a session", async () => {
    resolve.mockResolvedValue(null);
    restore
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ systemAccount: { id: "system" } });
    await RequestContext.run(
      async () => {
        const credentials: JobHeaders[] = [
          { "auth-oauth-access-token-id": "expired" },
          { "auth-api-key-id": "unknown" },
          { "auth-api-key-id": "system" },
        ];
        for (const credential of credentials) {
          await expect(
            service.restore({ ...actor, ...credential }),
          ).rejects.toThrow(UnauthorizedException);
        }
        expect(initialize).not.toHaveBeenCalled();
      },
      { type: "queue" },
    );
  });

  const withDatabase = (callback: () => Promise<void>) =>
    RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, {
          getContext: vi.fn().mockReturnThis(),
          getSessionContext: () => undefined,
        } as unknown as EntityManager);
        await callback();
      },
      { type: "queue" },
    );

  const personalKey = Object.assign(new UserApiKey(), { id: "personal" });

  it("reloads a session user without a workspace and rejects revoked users", async () => {
    await withDatabase(async () => {
      const headers = { "auth-user-id": user.id };
      findUser
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...user, banned: true })
        .mockResolvedValueOnce(user);
      await expect(service.restore(headers)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.restore(headers)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(initialize).not.toHaveBeenCalled();
      await service.restore(headers);
      expect(initialize).toHaveBeenCalledWith({
        user,
        session: null,
        apiKey: null,
      });
    });
  });

  it("keeps personal key restrictions without a workspace", async () => {
    restore.mockResolvedValue({ apiKey: personalKey, user });
    await withDatabase(async () => {
      await service.restore({
        "auth-user-id": user.id,
        "auth-api-key-id": personalKey.id,
      });
      expect(initialize).toHaveBeenCalledWith({
        user,
        session: null,
        apiKey: personalKey,
      });
      expect(findUser).not.toHaveBeenCalled();
    });
  });

  it("restores only the original system account and rechecks its workspace grant", async () => {
    const systemAccount = { id: "system" };
    const apiKey = Object.assign(new SystemApiKey(), {
      id: "system-key",
      systemAccount,
    });
    const headers = {
      "auth-api-key-id": apiKey.id,
      "auth-system-account-id": systemAccount.id,
    };
    await RequestContext.run(
      () => {
        RequestContext.set(ApiKey, apiKey);
        expect(service.capture()).toEqual(headers);
        RequestContext.set(Workspace, workspace);
        expect(service.capture()).toEqual({
          ...headers,
          "auth-workspace-id": workspace.id,
        });
      },
      { type: "http" },
    );
    await withDatabase(async () => {
      restore.mockResolvedValue({ apiKey, systemAccount });
      await service.restore(headers);
      expect(initialize).toHaveBeenCalledWith({
        apiKey,
        user: null,
        member: null,
        session: null,
        selectedWorkspace: null,
      });
      findWorkspace.mockResolvedValue(workspace);
      await expect(
        service.restore({ ...headers, "auth-workspace-id": workspace.id }),
      ).rejects.toThrow(UnauthorizedException);
      expect(clear).toHaveBeenCalledOnce();
      initialize.mockImplementationOnce(() => {
        RequestContext.set(Workspace, workspace);
      });
      await service.restore({ ...headers, "auth-workspace-id": workspace.id });
      expect(initialize).toHaveBeenLastCalledWith(
        expect.objectContaining({ apiKey, selectedWorkspace: workspace }),
      );
      await expect(
        service.restore({ ...headers, "auth-system-account-id": "another" }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  const membership = {
    id: member.id,
    user: { unwrap: () => user },
    workspace: { unwrap: () => workspace },
  };

  it("rejects a personal key owned by another user before loading the submitted membership", async () => {
    restore.mockResolvedValue({ apiKey: personalKey, user: { id: "other" } });
    findOne.mockImplementation(({ user: ownerId }: { user: string }) =>
      ownerId === user.id ? membership : null,
    );
    await withDatabase(async () => {
      await expect(
        service.restore({ ...actor, "auth-api-key-id": personalKey.id }),
      ).rejects.toThrow(UnauthorizedException);
      expect(findOne).not.toHaveBeenCalled();
      expect(initialize).not.toHaveBeenCalled();
    });
  });

  it.each(["session", "personal key"])(
    "restores a current user membership for a %s",
    async (kind) => {
      const personal = kind === "personal key";
      const auth = personal
        ? { ...actor, "auth-api-key-id": personalKey.id }
        : actor;
      restore.mockResolvedValue({ apiKey: personalKey, user });
      findOne.mockResolvedValue(membership);
      await withDatabase(async () => {
        await service.restore(auth);
        expect(findOne).toHaveBeenCalledWith(
          {
            id: member.id,
            user: user.id,
            workspace: workspace.id,
            status: "ACTIVE",
            type: "USER",
          },
          // unwrap() cannot provide current ban flags or workspace data from an ID-only reference.
          expect.objectContaining({
            populate: expect.arrayContaining(["user", "workspace"]),
            refresh: true,
          }),
        );
        expect(initialize).toHaveBeenCalledExactlyOnceWith({
          ...identity,
          member: membership,
          apiKey: personal ? personalKey : null,
        });
      });
    },
  );

  it("blocks forwarding from a child of a restored worker", async () => {
    findOne.mockResolvedValue(membership);
    await withDatabase(async () => {
      await service.restore(actor);
      await RequestContext.run(
        () => {
          RequestContext.set(User, user);
          expect(() => service.capture()).toThrow(ForbiddenException);
        },
        { type: "child" },
      );
    });
  });

  it("rejects missing memberships, missing users and banned users", async () => {
    await withDatabase(async () => {
      for (const invalid of [
        null,
        { ...membership, user: null },
        {
          ...membership,
          user: { unwrap: () => ({ id: user.id, banned: true }) },
        },
      ]) {
        findOne.mockResolvedValueOnce(invalid);
        await expect(service.restore(actor)).rejects.toThrow(
          UnauthorizedException,
        );
      }
      expect(initialize).not.toHaveBeenCalled();
    });
  });
});
