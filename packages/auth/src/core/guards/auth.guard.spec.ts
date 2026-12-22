import { IS_PUBLIC_KEY } from "@nest-boot/common";
import { RequestContext } from "@nest-boot/request-context";
import {
  type ExecutionContext,
  type Type,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test, type TestingModule } from "@nestjs/testing";
import { firstValueFrom, type Observable, of } from "rxjs";

import { stageIdentity } from "../../../test/fixtures/auth-context.fixture.js";
import { UserApiKey } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../api-key/entities/workspace-api-key.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import { AuthGuard } from "./auth.guard.js";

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
  const modules: TestingModule[] = [];

  afterEach(async () => {
    try {
      while (modules.length > 0) {
        await modules.pop()?.close();
      }
    } finally {
      vi.restoreAllMocks();
    }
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

  it("allows public routes without reading request context", async () => {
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
        RequestContext.set(Session, new Session());
        expect(guard.canActivate(createContext())).toBe(true);
      },
      { type: "http" },
    );
  });

  it.each(["user", "workspace_member"] as const)(
    "accepts an API key without a session (%s)",
    async (kind) => {
      const { guard } = await createGuard(
        AuthGuard,
        vi.fn(() => false),
      );
      await RequestContext.run(
        () => {
          stageIdentity({
            apiKey: Object.assign(
              kind === "user" ? new UserApiKey() : new WorkspaceApiKey(),
              {
                ...(kind === "user"
                  ? { user: new User() }
                  : { member: new WorkspaceMember() }),
              },
            ),
          });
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

  /**
   * Builds a testing module for the requested guard class.
   * @param GuardClass - Guard constructor under test.
   * @param getAllAndOverride - Mocked Reflector lookup.
   * @returns Resolved guard instance.
   */
  async function createGuard<T extends AuthGuard>(
    GuardClass: Type<T>,
    getAllAndOverride: ReturnType<typeof vi.fn>,
  ) {
    const reflector = {
      getAllAndOverride,
    };
    const moduleRef = await Test.createTestingModule({
      providers: [GuardClass, { provide: Reflector, useValue: reflector }],
    }).compile();
    modules.push(moduleRef);

    return {
      guard: moduleRef.get(GuardClass),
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
