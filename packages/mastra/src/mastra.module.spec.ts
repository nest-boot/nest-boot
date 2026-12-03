import { BodyLimitMiddleware, JsonBodyMiddleware } from "@mastra/nestjs";
import { type MiddlewareConsumer, RequestMethod } from "@nestjs/common";

import { MastraController } from "./controllers/mastra.controller.js";
import { MastraModule } from "./mastra.module.js";
import { MastraCoreModule } from "./mastra-core.module.js";
import { MastraStudioMiddleware } from "./mastra-studio.middleware.js";

describe("MastraModule (unit)", () => {
  it("preserves MastraModule identity across forRoot and forRootAsync registrations", () => {
    const headless = MastraModule.forRoot({});
    expect(headless.module).toBe(MastraModule);

    const explicitHeadless = MastraModule.forRoot({
      server: { enabled: false },
    });
    expect(explicitHeadless.module).toBe(MastraModule);

    const withServer = MastraModule.forRoot({ server: true });
    expect(withServer.module).toBe(MastraModule);

    const asyncModule = MastraModule.forRootAsync({
      useFactory: () => ({}),
    });
    expect(asyncModule.module).toBe(MastraModule);
  });

  it("configures Studio and body-parsing middlewares only when enabled", () => {
    const applied: { middlewares: unknown[]; routes: unknown[] }[] = [];
    const mockConsumer: MiddlewareConsumer = {
      apply: (...middlewares: unknown[]) => ({
        exclude: () => {
          throw new Error("Unexpected exclude");
        },
        forRoutes: (...routes: unknown[]) => {
          applied.push({ middlewares, routes });
          return mockConsumer;
        },
      }),
    };

    new MastraCoreModule({}).configure(mockConsumer);
    expect(applied).toEqual([]);

    class DynamicMastraController extends MastraController {}
    new MastraCoreModule(
      { server: { prefix: "/custom/mastra" }, studio: true },
      DynamicMastraController,
    ).configure(mockConsumer);

    expect(applied).toEqual([
      {
        middlewares: [MastraStudioMiddleware],
        routes: [
          { path: "/custom/mastra/studio", method: RequestMethod.GET },
          { path: "/custom/mastra/studio/{*path}", method: RequestMethod.GET },
        ],
      },
      {
        middlewares: [BodyLimitMiddleware, JsonBodyMiddleware],
        routes: [DynamicMastraController],
      },
    ]);
  });
});
