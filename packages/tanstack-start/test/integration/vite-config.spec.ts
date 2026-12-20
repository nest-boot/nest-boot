import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { nestBoot } from "@nest-boot/vite";
import { normalizePath, resolveConfig } from "vite";

import { tanstackStart } from "../../src/index.js";
import { createViteProject } from "../fixtures/vite-project.fixture.js";

it.each([
  { source: "web", routes: "routes", entry: "server.ts", defaults: true },
  { source: "frontend", routes: "pages", entry: "custom.ts", defaults: false },
])(
  "resolves the Start entry under $source and preserves Vite overrides",
  async ({ source, routes, entry, defaults }) => {
    const { root, directory } = await createViteProject(source, routes);
    await writeFile(join(directory, entry), "export default {}");
    const config = await resolveConfig(
      {
        root,
        configFile: false,
        resolve: defaults ? {} : { tsconfigPaths: false },
        ssr: { external: defaults ? ["custom-package"] : true },
        plugins: [
          nestBoot(),
          defaults
            ? tanstackStart()
            : tanstackStart({
                srcDirectory: source,
                router: { routesDirectory: routes },
                server: { entry },
              }),
        ],
      },
      "build",
    );
    const tree = await readFile(join(directory, "routeTree.gen.ts"), "utf8");
    expect(tree).toContain(`./${routes}/__root`);
    expect(config.resolve.tsconfigPaths).toBe(defaults);
    expect(config.ssr.external).toEqual(
      defaults
        ? expect.arrayContaining([
            "custom-package",
            "@nest-boot/request-context",
            "@nest-boot/tanstack-start/runtime",
          ])
        : true,
    );
    expect(config.resolve.alias).toContainEqual({
      find: "virtual:tanstack-start-server-entry",
      replacement: normalizePath(join(directory, entry)),
    });
  },
);

it("explains how to install the missing Nest plugin", async () => {
  const { root } = await createViteProject();
  await expect(
    resolveConfig(
      { root, configFile: false, plugins: [tanstackStart()] },
      "serve",
    ),
  ).rejects.toThrow("Add nestBoot() from @nest-boot/vite");
});
