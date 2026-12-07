import { ConfigService } from "@nest-boot/config";

import type { MastraModuleOptions } from "../types/mastra-module-options.type.js";
import { extractMastraCoreConfig } from "./extract-mastra-core-config.util.js";
import { resolveMastraOptions } from "./resolve-mastra-options.util.js";

describe("extractMastraCoreConfig and resolveMastraOptions", () => {
  it.each([
    { port: 4111 },
    { host: "0.0.0.0" },
    { auth: { enabled: false } },
    { customRouteAuthConfig: new Map() },
    { apiRoutes: [] },
    { middleware: [] },
    { cors: {} },
    { apiPrefix: "/api" },
  ])("rejects unsupported standalone server option %j", (server) => {
    expect(() =>
      resolveMastraOptions({ server } as unknown as MastraModuleOptions),
    ).toThrow(/MastraModule does not support server\..*NestJS/);
  });

  it("strips Nest-only server and studio options while initializing default observability", () => {
    const configService = new ConfigService({});
    Reflect.set(configService, "skipProcessEnv", true);

    const coreConfig = extractMastraCoreConfig(
      resolveMastraOptions({ server: { prefix: "/mastra" }, studio: true }),
      configService,
    );

    expect(coreConfig).not.toHaveProperty("server");
    expect(coreConfig).not.toHaveProperty("studio");
    expect(coreConfig).not.toHaveProperty("storage");
    expect(coreConfig.observability).toBeDefined();
  });
});
