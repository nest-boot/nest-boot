import { ConfigService } from "@nest-boot/config";
import { z } from "zod";

import type { MastraModuleExtras } from "../interfaces/mastra-module-extras.interface.js";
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
      resolveMastraOptions(undefined, {
        server,
      } as unknown as MastraModuleExtras),
    ).toThrow(/MastraModule does not support server\..*NestJS/);
  });

  it("strips Nest-only server and studio options while initializing default observability and UUIDv7 idGenerator", () => {
    const configService = new ConfigService({});
    Reflect.set(configService, "skipProcessEnv", true);

    const coreConfig = extractMastraCoreConfig(
      resolveMastraOptions(undefined, {
        server: { prefix: "/mastra" },
        studio: true,
      }),
      configService,
    );

    expect(coreConfig).not.toHaveProperty("server");
    expect(coreConfig).not.toHaveProperty("studio");
    expect(coreConfig).not.toHaveProperty("storage");
    expect(coreConfig.observability).toBeDefined();
    expect(coreConfig.idGenerator).toBeTypeOf("function");

    const firstId = coreConfig.idGenerator?.();
    const secondId = coreConfig.idGenerator?.({
      idType: "message",
      source: "memory",
    });
    expect(z.uuidv7().safeParse(firstId).success).toBe(true);
    expect(z.uuidv7().safeParse(secondId).success).toBe(true);
    expect(firstId).not.toBe(secondId);
  });

  it("preserves an explicit idGenerator option over the default UUIDv7 generator", () => {
    const configService = new ConfigService({});
    Reflect.set(configService, "skipProcessEnv", true);
    const customIdGenerator = vi.fn(() => "custom-id");

    const coreConfig = extractMastraCoreConfig(
      resolveMastraOptions({ idGenerator: customIdGenerator }),
      configService,
    );

    expect(coreConfig.idGenerator).toBe(customIdGenerator);
    expect(coreConfig.idGenerator?.()).toBe("custom-id");
  });
});
