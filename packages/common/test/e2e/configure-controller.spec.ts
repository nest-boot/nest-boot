import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  Inject,
  Injectable,
  Module,
  Scope,
  SetMetadata,
  UseGuards,
} from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import {
  ConfigurableModuleBuilder,
  configureController,
  IS_PUBLIC_KEY,
  Public,
} from "../../src/index.js";

const GUARD_HEADER_TOKEN = Symbol("GUARD_HEADER_TOKEN");

@Injectable()
class HeaderGuard implements CanActivate {
  constructor(
    @Inject(GUARD_HEADER_TOKEN)
    private readonly expectedHeader: string,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }
    const request = context
      .switchToHttp()
      .getRequest<{ headers?: Record<string, string | undefined> }>();
    return request.headers?.["x-secret"] === this.expectedHeader;
  }
}

@Controller("/default")
class PingController {
  @Get()
  ping() {
    return { ok: true };
  }
}

interface EndpointExtras {
  path?: string;
  decorators?: readonly ClassDecorator[];
}

const { ConfigurableModuleClass } = new ConfigurableModuleBuilder<
  Record<string, never>
>()
  .setClassMethodName("forRoot")
  .setExtras<EndpointExtras>(
    { path: "/default", decorators: [] },
    (definition, extras) => ({
      ...definition,
      controllers: [
        ...(definition.controllers ?? []),
        configureController(PingController, extras),
      ],
    }),
  )
  .build();

@Module({})
class PingModule extends ConfigurableModuleClass {}

describe("configureController - e2e", () => {
  it("mounts isolated controllers with custom paths, imported guard dependencies, and request-scoped APP_GUARD", async () => {
    const seenTags: (string | undefined)[] = [];

    @Module({
      providers: [{ provide: GUARD_HEADER_TOKEN, useValue: "open-sesame" }],
      exports: [GUARD_HEADER_TOKEN],
    })
    class GuardConfigModule {}

    const boot = async (path: string, decorators: ClassDecorator[]) => {
      const moduleRef = await Test.createTestingModule({
        imports: [
          PingModule.forRootAsync({
            path,
            decorators,
            imports: [GuardConfigModule],
            useFactory: () => ({}),
          }),
        ],
        providers: [
          {
            provide: APP_GUARD,
            scope: Scope.REQUEST,
            inject: [Reflector],
            useFactory: (reflector: Reflector) => ({
              canActivate(context: ExecutionContext) {
                seenTags.push(
                  reflector.getAllAndOverride<string>("app-tag", [
                    context.getHandler(),
                    context.getClass(),
                  ]),
                );
                return true;
              },
            }),
          },
        ],
      }).compile();
      const app = moduleRef.createNestApplication();
      await app.init();
      await app.listen(0);
      return app;
    };

    const [protectedApp, publicApp] = await Promise.all([
      boot("/protected-ping", [
        UseGuards(HeaderGuard),
        SetMetadata("app-tag", "protected"),
      ]),
      boot("/public-ping", [
        Public(),
        UseGuards(HeaderGuard),
        SetMetadata("app-tag", "public"),
      ]),
    ]);

    try {
      const protectedUrl = await protectedApp.getUrl();
      const publicUrl = await publicApp.getUrl();

      const denied = await fetch(`${protectedUrl}/protected-ping`);
      expect(denied.status).toBe(403);

      const allowed = await fetch(`${protectedUrl}/protected-ping`, {
        headers: { "x-secret": "open-sesame" },
      });
      expect(allowed.status).toBe(200);
      expect(await allowed.json()).toEqual({ ok: true });

      const publicRes = await fetch(`${publicUrl}/public-ping`);
      expect(publicRes.status).toBe(200);
      expect(await publicRes.json()).toEqual({ ok: true });

      expect(seenTags).toEqual(["protected", "protected", "public"]);
    } finally {
      await Promise.all([protectedApp.close(), publicApp.close()]);
    }
  });
});
