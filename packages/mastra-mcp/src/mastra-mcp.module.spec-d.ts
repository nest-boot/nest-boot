import { expectTypeOf } from "vitest";

import {
  MastraMcpModule,
  type MastraMcpModuleOptions,
  type MCPServerConfig,
} from "./index.js";

it("keeps SDK options and accepts instance arrays and array callbacks for capabilities", () => {
  type Keys = "tools" | "agents" | "workflows";
  expectTypeOf<Omit<MastraMcpModuleOptions, Keys>>().toEqualTypeOf<
    Omit<MCPServerConfig, Keys>
  >();
  const config = { name: "Workspace", version: "1.0.0", tools: [] } as const;
  MastraMcpModule.forRoot(config);
  MastraMcpModule.forRootAsync({
    useFactory: () => ({
      ...config,
      tools: () => [] as const,
      agents: () => Promise.resolve([]),
      workflows: () => [],
    }),
  });

  // @ts-expect-error The server requires an explicit tools array.
  MastraMcpModule.forRoot({ name: "Workspace", version: "1.0.0" });
  // @ts-expect-error Tools take their names from instance IDs.
  MastraMcpModule.forRoot({ ...config, tools: {} });
  MastraMcpModule.forRootAsync({
    // @ts-expect-error Callbacks must also return arrays.
    useFactory: () => ({ ...config, agents: () => ({}) }),
  });
  // @ts-expect-error Workflows take their names from instance IDs.
  MastraMcpModule.forRoot({ ...config, workflows: {} });
});
