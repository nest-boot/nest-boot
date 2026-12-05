import type { MastraModuleOptions } from "../types/mastra-module-options.type.js";
import { extractMastraCoreConfig } from "./extract-mastra-core-config.util.js";

describe("extractMastraCoreConfig", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", undefined);
    vi.stubEnv("MASTRA_DATABASE_URL", undefined);
    vi.stubEnv("MASTRA_CLICKHOUSE_URL", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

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
      extractMastraCoreConfig({ server } as unknown as MastraModuleOptions),
    ).toThrow(/MastraModule does not support server\..*NestJS/);
  });
});
