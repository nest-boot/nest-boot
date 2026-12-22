import { RequestContext } from "@nest-boot/request-context";
import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  ForbiddenException,
  Get,
} from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants.js";
import { Test } from "@nestjs/testing";

import { AuthAbility } from "../auth.ability.js";
import { GuardAuthorize } from "./guard-authorize.decorator.js";

class Article {}

/**
 * Executes a callback inside an active `RequestContext` bound to the given ability.
 * @param ability - Ability to bind, or `undefined` to leave unset.
 * @param fn - Callback executed within the context.
 * @returns Callback result.
 */
function runWithAbility<T>(
  ability: AuthAbility | undefined,
  fn: () => Promise<T> | T,
): Promise<T> {
  return RequestContext.run(
    () => {
      if (ability) {
        RequestContext.set(AuthAbility, ability);
      }
      return fn();
    },
    { type: "http" },
  );
}

describe("@GuardAuthorize", () => {
  it("validates shorthand arguments and decorator targets at decoration time", () => {
    expect(() => GuardAuthorize("", Article)).toThrow(TypeError);
    expect(() => GuardAuthorize("   ", Article)).toThrow(TypeError);
    expect(() => GuardAuthorize("read", "   ")).toThrow(TypeError);
    expect(() => GuardAuthorize("read", null as never)).toThrow(TypeError);
    expect(() => GuardAuthorize("read", Article, "")).toThrow(TypeError);
    expect(() => GuardAuthorize("read", Article, "   ")).toThrow(TypeError);
    expect(() => {
      const decorator = GuardAuthorize("read", Article) as unknown as (
        target: object,
        propertyKey?: string | symbol,
        descriptor?: PropertyDescriptor,
      ) => unknown;
      decorator({}, "prop");
    }).toThrow(TypeError);
    expect(() => {
      const decorator = GuardAuthorize("read", Article) as unknown as (
        target: object,
        propertyKey?: string | symbol,
        descriptor?: PropertyDescriptor,
      ) => unknown;
      decorator({}, "prop", { value: 123 });
    }).toThrow(TypeError);
  });

  it("applies class-level and method-level guards in top-to-bottom AND short-circuit order", async () => {
    const order: string[] = [];

    @GuardAuthorize(({ ability }) => {
      order.push("class-1");
      return ability.can("read", Article);
    })
    @GuardAuthorize(({ ability }) => {
      order.push("class-2");
      return ability.can("update", Article);
    })
    class TestController {
      @GuardAuthorize("read", Article)
      @GuardAuthorize("update", Article, "title")
      edit(): string {
        return "ok";
      }
    }

    const classGuards = Reflect.getMetadata(
      GUARDS_METADATA,
      TestController,
    ) as CanActivate[];
    expect(classGuards).toHaveLength(2);

    const methodGuards = Reflect.getMetadata(
      GUARDS_METADATA,
      TestController.prototype.edit,
    ) as CanActivate[];
    expect(methodGuards).toHaveLength(2);

    const mockContext = {} as ExecutionContext;

    await runWithAbility(
      new AuthAbility([
        { action: "read", subject: Article },
        { action: "update", subject: Article, fields: ["title"] },
      ]),
      () => {
        order.length = 0;
        for (const guard of classGuards) {
          expect(guard.canActivate(mockContext)).toBe(true);
        }
        expect(order).toEqual(["class-1", "class-2"]);
        for (const guard of methodGuards) {
          expect(guard.canActivate(mockContext)).toBe(true);
        }
      },
    );

    await runWithAbility(
      new AuthAbility([{ action: "read", subject: Article }]),
      () => {
        expect(methodGuards[0].canActivate(mockContext)).toBe(true);
        expect(() => methodGuards[1].canActivate(mockContext)).toThrow(
          ForbiddenException,
        );
      },
    );

    // Fail-closed when no AuthAbility is present
    await runWithAbility(undefined, () => {
      expect(() => methodGuards[0].canActivate(mockContext)).toThrow(
        ForbiddenException,
      );
      expect(() => classGuards[0].canActivate(mockContext)).toThrow(
        ForbiddenException,
      );
    });
  });

  it("supports async predicates with ExecutionContext and checks active ability after resolution", async () => {
    @GuardAuthorize(async ({ ability }, ctx) => {
      const header = ctx
        .switchToHttp()
        .getRequest<{ headers: Record<string, string> }>().headers["x-allow"];
      await Promise.resolve();
      return header === "yes" && ability.can("manage", Article);
    })
    class AsyncController {}

    const [guard] = Reflect.getMetadata(
      GUARDS_METADATA,
      AsyncController,
    ) as CanActivate[];

    const makeCtx = (allow: string) =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({ headers: { "x-allow": allow } }),
        }),
      }) as unknown as ExecutionContext;

    await runWithAbility(
      new AuthAbility([{ action: "manage", subject: Article }]),
      async () => {
        await expect(guard.canActivate(makeCtx("yes"))).resolves.toBe(true);
        await expect(guard.canActivate(makeCtx("no"))).rejects.toThrow(
          ForbiddenException,
        );
      },
    );
  });

  it("enforces class-level and method-level authorization end-to-end in NestJS HTTP without global AuthGuard", async () => {
    let activeAbility: AuthAbility | undefined;

    @Controller("articles")
    @GuardAuthorize("read", Article)
    class ArticleController {
      @Get()
      list() {
        return { ok: true };
      }

      @Get("admin")
      @GuardAuthorize("manage", Article)
      admin() {
        return { admin: true };
      }
    }

    const moduleRef = await Test.createTestingModule({
      controllers: [ArticleController],
    }).compile();

    const app = moduleRef.createNestApplication();
    try {
      app.use((_req: unknown, _res: unknown, next: () => void) => {
        void RequestContext.run(
          () => {
            if (activeAbility) {
              RequestContext.set(AuthAbility, activeAbility);
            }
            next();
          },
          { type: "http" },
        );
      });
      await app.listen(0, "127.0.0.1");
      const url = await app.getUrl();

      activeAbility = undefined;
      expect((await fetch(`${url}/articles`)).status).toBe(403);

      activeAbility = new AuthAbility([{ action: "read", subject: Article }]);
      const listRes = await fetch(`${url}/articles`);
      expect(listRes.status).toBe(200);
      expect(await listRes.json()).toEqual({ ok: true });
      expect((await fetch(`${url}/articles/admin`)).status).toBe(403);

      activeAbility = new AuthAbility([{ action: "manage", subject: Article }]);
      const adminRes = await fetch(`${url}/articles/admin`);
      expect(adminRes.status).toBe(200);
      expect(await adminRes.json()).toEqual({ admin: true });
    } finally {
      await app.close();
    }
  });
});
