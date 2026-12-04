import { EntityManager } from "@mikro-orm/core";
import { IS_PUBLIC_KEY } from "@nest-boot/common";
import { RequestContext } from "@nest-boot/request-context";
import {
  type ExecutionContext,
  type Type,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { firstValueFrom, type Observable, of } from "rxjs";

import { stageIdentity } from "../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../test/fixtures/enabled-auth-features.fixture.js";
import { ApiKey } from "../api-key/entities/api-key.entity.js";
import { UserApiKey } from "../api-key/objects/user-api-key.object.js";
import { WorkspaceApiKey } from "../api-key/objects/workspace-api-key.object.js";
import { MODULE_OPTIONS_TOKEN } from "../auth.module-definition.js";
import { AuthAbility } from "../common/auth.ability.js";
import { getAuthAbility } from "../common/utils/get-auth-ability.util.js";
import { Workspace } from "../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../workspace/entities/workspace-member.entity.js";
import { AuthGuard } from "./auth.guard.js";
import { AuthContext } from "./auth-context.js";
import { SELECTED_WORKSPACE } from "./constants/auth.constants.js";
import { Session as BaseSession } from "./entities/session.entity.js";
import { User as BaseUser } from "./entities/user.entity.js";
import type { AuthModuleOptions } from "./interfaces/auth-module-options.interface.js";

class TestController {}

class PromiseAuthGuard extends AuthGuard {
  override canActivate(_context: ExecutionContext): Promise<boolean> {
    return Promise.resolve(true);
  }
}

class ObservableDelegateAuthGuard extends AuthGuard {
  override canActivate(_context: ExecutionContext): Observable<boolean> {
    return of(true);
  }
}

class PublicAwareAuthGuard extends AuthGuard {
  isContextPublic(context: ExecutionContext): boolean {
    return this.isPublic(context);
  }
}

describe("AuthGuard", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("replaces cached grants after an identity switch and clears departed workspace grants", async () => {
    const { guard } = await createGuard(
      AuthGuard,
      vi.fn(() => false),
      withAuthTestFeatures({
        workspace: { enabled: true },
        buildAbility: ({ builder: { cannot }, user, workspace }) => {
          if (user) {
            cannot("read", BaseUser, { id: { $ne: user.id } });
          }
          if (workspace) {
            cannot("update", Workspace, { id: { $ne: workspace.id } });
          }
        },
      }),
    );
    const original = Object.assign(new BaseUser(), {
      id: "original",
      permissions: ["user:read"],
    });
    const replacement = Object.assign(new BaseUser(), {
      id: "replacement",
      permissions: ["user:read"],
    });
    const workspace = Object.assign(new Workspace(), { id: "workspace" });
    await RequestContext.run(
      () => {
        RequestContext.set(BaseSession, new BaseSession());
        RequestContext.set(BaseUser, original);
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        RequestContext.set(
          WorkspaceMember,
          Object.assign(new WorkspaceMember(), {
            workspace,
            user: original,
            permissions: ["workspace:update"],
          }),
        );
        expect(guard.canActivate(createContext())).toBe(true);
        const originalAbility = RequestContext.get(AuthAbility);
        expect(originalAbility?.can("read", original)).toBe(true);
        expect(RequestContext.get(AuthAbility)?.can("update", workspace)).toBe(
          true,
        );
        RequestContext.set(BaseUser, replacement);
        RequestContext.delete(WorkspaceMember);
        RequestContext.delete(SELECTED_WORKSPACE);
        guard.refreshAbility();
        const refreshed = RequestContext.get(AuthAbility);
        expect(refreshed).not.toBe(originalAbility);
        expect(refreshed?.can("read", replacement)).toBe(true);
        expect(refreshed?.can("read", original)).toBe(false);
        expect(RequestContext.get(AuthAbility)?.can("update", Workspace)).toBe(
          false,
        );
        expect(guard.canActivate(createContext())).toBe(true);
        expect(RequestContext.get(AuthAbility)?.can("update", Workspace)).toBe(
          false,
        );
        RequestContext.delete(BaseUser);
        guard.refreshAbility();
        expect(RequestContext.get(AuthAbility)?.can("update", Workspace)).toBe(
          false,
        );
      },
      { type: "http" },
    );
  });

  it("allows promise-returning subclasses and adapted observable results", async () => {
    const promise = await createGuard(PromiseAuthGuard, vi.fn());
    const observable = await createGuard(ObservableDelegateAuthGuard, vi.fn());
    await expect(promise.guard.canActivate(createContext())).resolves.toBe(
      true,
    );
    await expect(
      firstValueFrom(observable.guard.canActivate(createContext())),
    ).resolves.toBe(true);
  });

  it("allows subclasses to reuse the public route metadata lookup", async () => {
    const handler = () => undefined;
    const context = {
      getClass: vi.fn(() => TestController),
      getHandler: vi.fn(() => handler),
    } as unknown as ExecutionContext;
    const getAllAndOverride = vi.fn((key) => key === IS_PUBLIC_KEY);
    const { guard } = await createGuard(
      PublicAwareAuthGuard,
      getAllAndOverride,
    );
    expect(guard.isContextPublic(context)).toBe(true);
    expect(getAllAndOverride).toHaveBeenCalledWith(IS_PUBLIC_KEY, [
      handler,
      TestController,
    ]);
  });

  it("allows public routes without a session", async () => {
    const { guard } = await createGuard(
      AuthGuard,
      vi.fn((key) => key === IS_PUBLIC_KEY),
    );
    const context = {
      getClass: vi.fn(),
      getHandler: vi.fn(),
    } as unknown as ExecutionContext;
    const get = vi.spyOn(RequestContext, "get");
    expect(guard.canActivate(context)).toBe(true);
    expect(get).not.toHaveBeenCalled();
  });

  it("rejects protected routes outside a request context without reading identity", async () => {
    const { guard } = await createGuard(
      AuthGuard,
      vi.fn(() => false),
    );
    const get = vi.spyOn(RequestContext, "get");
    expect(() => guard.canActivate(createContext())).toThrow(
      UnauthorizedException,
    );
    expect(get).not.toHaveBeenCalled();
  });

  it("requires a session or API key inside an active request context", async () => {
    const { guard } = await createGuard(
      AuthGuard,
      vi.fn(() => false),
    );
    await RequestContext.run(
      () => {
        expect(() => guard.canActivate(createContext())).toThrow(
          UnauthorizedException,
        );
        RequestContext.set(BaseSession, new BaseSession());
        expect(guard.canActivate(createContext())).toBe(true);
      },
      { type: "http" },
    );
  });

  it.each([UserApiKey, WorkspaceApiKey])(
    "accepts an API key without a session (%s)",
    async (Key) => {
      const { guard } = await createGuard(
        AuthGuard,
        vi.fn(() => false),
      );
      await RequestContext.run(
        () => {
          stageIdentity({ apiKey: new Key(new ApiKey()) });
          expect(guard.canActivate(createContext())).toBe(true);
        },
        { type: "http" },
      );
    },
  );

  it("propagates unexpected identity lookup errors", async () => {
    const { guard } = await createGuard(
      AuthGuard,
      vi.fn(() => false),
    );
    const error = new Error("Identity lookup failed");
    await RequestContext.run(
      () => {
        vi.spyOn(RequestContext, "get").mockImplementation(() => {
          throw error;
        });
        expect(() => guard.canActivate(createContext())).toThrow(error);
      },
      { type: "http" },
    );
  });

  it("does not build an ability for unauthenticated protected routes", async () => {
    const buildAbility = vi.fn();
    const { guard } = await createGuard(
      AuthGuard,
      vi.fn(() => false),
      { workspace: { enabled: true }, buildAbility },
    );
    await RequestContext.run(
      () => {
        expect(() => guard.canActivate(createContext())).toThrow(
          UnauthorizedException,
        );
      },
      { type: "http" },
    );
    expect(buildAbility).not.toHaveBeenCalled();
  });

  it("prepares an anonymous ability for unauthenticated public routes and a user ability for authenticated public routes", async () => {
    const buildAbility = vi.fn(({ builder: rules, permissions }) => {
      rules.can("read", "PublicPost");
      if (permissions.includes("post:read")) {
        rules.can("read", "PrivatePost");
      }
    });
    const { guard } = await createGuard(
      AuthGuard,
      vi.fn((key) => key === IS_PUBLIC_KEY),
      {
        user: { permissions: ["post:read"] },
        buildAbility,
      },
    );

    // Anonymous request on @Public() route: receives anonymous ability (only explicitly granted public rules).
    await RequestContext.run(
      () => {
        expect(guard.canActivate(createContext())).toBe(true);
        expect(getAuthAbility().can("read", "PublicPost")).toBe(true);
        expect(getAuthAbility().can("read", "PrivatePost")).toBe(false);
      },
      { type: "http" },
    );
    expect(buildAbility).toHaveBeenCalledTimes(1);
    expect(buildAbility).toHaveBeenLastCalledWith(
      expect.objectContaining({
        user: null,
        workspace: null,
        permissions: [],
      }),
    );

    // Authenticated request on @Public() route: receives user's full ability.
    const user = Object.assign(new BaseUser(), {
      id: "user-1",
      permissions: ["post:read"],
    });
    await RequestContext.run(
      () => {
        RequestContext.set(BaseSession, new BaseSession());
        RequestContext.set(BaseUser, user);
        expect(guard.canActivate(createContext())).toBe(true);
        expect(getAuthAbility().can("read", "PublicPost")).toBe(true);
        expect(getAuthAbility().can("read", "PrivatePost")).toBe(true);
      },
      { type: "http" },
    );
    expect(buildAbility).toHaveBeenCalledTimes(2);
  });

  it("prepares the unified ability for authenticated requests", async () => {
    const buildAbility = vi.fn(({ builder: rules, permissions }) => {
      if (permissions.includes("post:read")) {
        rules.can("read", "Post");
      }
    });
    const { guard } = await createGuard(
      AuthGuard,
      vi.fn(() => false),
      {
        user: { permissions: ["post:read"] },
        buildAbility,
      },
    );
    const user = Object.assign(new BaseUser(), {
      id: "user-1",
      permissions: ["post:read"],
    });
    await RequestContext.run(
      () => {
        RequestContext.set(BaseSession, new BaseSession());
        RequestContext.set(BaseUser, user);
        expect(guard.canActivate(createContext())).toBe(true);
        expect(RequestContext.get(AuthAbility)?.can("read", "Post")).toBe(true);
      },
      { type: "http" },
    );
    expect(buildAbility).toHaveBeenCalledTimes(1);
  });

  /**
   * Builds a testing module for the requested guard class.
   * @param GuardClass - Guard constructor under test.
   * @param getAllAndOverride - Mocked Reflector lookup.
   * @param options - Optional AuthModuleOptions.
   * @returns Resolved guard and auth context instances.
   */
  async function createGuard<T extends AuthGuard>(
    GuardClass: Type<T>,
    getAllAndOverride: ReturnType<typeof vi.fn>,
    options: AuthModuleOptions = {},
  ) {
    const reflector = {
      getAllAndOverride,
    };
    const moduleRef = await Test.createTestingModule({
      providers: [
        GuardClass,
        AuthContext,
        { provide: Reflector, useValue: reflector },
        { provide: MODULE_OPTIONS_TOKEN, useValue: options },
        {
          provide: EntityManager,
          useValue: {
            getSessionContext: vi.fn(),
            setSessionContext: vi.fn(),
          },
        },
      ],
    }).compile();

    return {
      guard: moduleRef.get(GuardClass),
      authContext: moduleRef.get(AuthContext),
    };
  }

  /**
   * Builds a minimal ExecutionContext stub for guard tests.
   * @returns Stub ExecutionContext.
   */
  function createContext(): ExecutionContext {
    return {
      getClass: vi.fn(() => TestController),
      getHandler: vi.fn(() => () => undefined),
    } as unknown as ExecutionContext;
  }
});
