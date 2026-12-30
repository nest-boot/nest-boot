import { EntityManager } from "@mikro-orm/core";
import { DatabaseSession } from "@nest-boot/database";
import type { JobAuth } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import * as fc from "fast-check";

import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { UserApiKey } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../api-key/entities/workspace-api-key.entity.js";
import { ApiKeyAuthenticationService } from "../../api-key/services/api-key-authentication.service.js";
import { User } from "../../core/entities/user.entity.js";
import { AuthContextService } from "../../core/services/auth-context.service.js";
import { OAUTH_GRANT } from "../../oauth-provider/constants/oauth-provider.constants.js";
import { OAuthGrantService } from "../../oauth-provider/services/oauth-grant.service.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceMemberRepository } from "../../workspace/repositories/workspace-member.repository.js";
import { JobAuthService } from "./job-auth.service.js";

describe("workspace job authorization", () => {
  const initialize = vi.fn();
  const resolve = vi.fn();
  const restore = vi.fn();
  const findOne = vi.fn();
  let module: TestingModule;
  let service: JobAuthService;
  const user = Object.assign(new User(), { id: "u1" });
  const workspace = Object.assign(new Workspace(), { id: "w1" });
  const member = Object.assign(new WorkspaceMember(), { id: "m1" });
  const actor = {
    userId: user.id,
    workspaceId: workspace.id,
    workspaceMemberId: member.id,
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
        { provide: AuthContextService, useValue: { initialize } },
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

  it("captures only the actor and the active credential reference", async () => {
    await RequestContext.run(
      () => {
        RequestContext.set(Workspace, workspace);
        RequestContext.set(WorkspaceMember, member);
        RequestContext.set(User, user);
        expect(service.capture()).toStrictEqual(actor);
        RequestContext.set(ApiKey, key);
        expect(service.capture()).toStrictEqual({ ...actor, apiKeyId: key.id });
        RequestContext.delete(User);
        expect(service.capture()).toStrictEqual({
          ...actor,
          userId: undefined,
          apiKeyId: key.id,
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
          oauthAccessTokenId: "oauth1",
        });
      },
      { type: "http" },
    );
  });

  it("requires both workspace and membership and rejects forwarding by a worker", async () => {
    expect(() => service.capture()).toThrow(ForbiddenException);
    await RequestContext.run(
      () => {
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
        RequestContext.set(Workspace, workspace);
        RequestContext.set(WorkspaceMember, member);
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
          const credential =
            kind === "oauth"
              ? { oauthAccessTokenId: "grant" }
              : { apiKeyId: key.id };
          const auth: JobAuth = {
            userId: user?.id,
            workspaceId,
            workspaceMemberId,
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
              for (const mismatch of [
                { userId: "different" },
                { workspaceId: "different" },
                { workspaceMemberId: "different" },
              ]) {
                await expect(
                  service.restore({ ...auth, ...mismatch }),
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

  it("rejects incomplete session identifiers before querying membership", async () => {
    for (const field of ["userId", "workspaceId", "workspaceMemberId"]) {
      await expect(
        service.restore({ ...actor, [field]: undefined }),
      ).rejects.toThrow(UnauthorizedException);
    }
    expect(findOne).not.toHaveBeenCalled();
    expect(initialize).not.toHaveBeenCalled();
  });

  it("rejects submitted API keys when the API key feature is disabled", async () => {
    const disabled = await createModule(null);
    try {
      await expect(
        disabled.get(JobAuthService).restore({ ...actor, apiKeyId: key.id }),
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
        for (const credential of [
          { oauthAccessTokenId: "expired" },
          { apiKeyId: "unknown" },
          { apiKeyId: "system" },
        ]) {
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
        service.restore({ ...actor, apiKeyId: personalKey.id }),
      ).rejects.toThrow(UnauthorizedException);
      expect(findOne).not.toHaveBeenCalled();
      expect(initialize).not.toHaveBeenCalled();
    });
  });

  it.each(["session", "personal key"])(
    "restores a current user membership for a %s",
    async (kind) => {
      const personal = kind === "personal key";
      const auth = personal ? { ...actor, apiKeyId: personalKey.id } : actor;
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
          RequestContext.set(Workspace, workspace);
          RequestContext.set(WorkspaceMember, member);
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
