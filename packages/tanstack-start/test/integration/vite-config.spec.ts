import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { normalizePath, resolveConfig } from "vite";

import { nestBoot } from "../../src/index.js";

it.each([
  { source: "web", routes: "routes", entry: "server.ts", defaults: true },
  { source: "frontend", routes: "pages", entry: "custom.ts", defaults: false },
])(
  "resolves the Start entry under $source and preserves Vite overrides",
  async ({ source, routes, entry, defaults }) => {
    const root = await mkdtemp(join(tmpdir(), "nest-boot-vite-"));
    vi.stubEnv("TSR_TMP_DIR", join(root, "tmp"));
    try {
      const directory = join(root, source);
      await mkdir(join(directory, routes), { recursive: true });
      await writeFile(
        join(directory, routes, "__root.tsx"),
        'import { createRootRoute } from "@tanstack/react-router"; export const Route = createRootRoute();',
      );
      await writeFile(
        join(directory, "router.ts"),
        "export function getRouter() {}",
      );
      await writeFile(join(directory, entry), "export default {}");
      const config = await resolveConfig(
        {
          root,
          configFile: false,
          resolve: defaults ? {} : { tsconfigPaths: false },
          ssr: { external: ["custom-package"] },
          plugins: [
            defaults
              ? nestBoot()
              : nestBoot({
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
        expect.arrayContaining([
          "custom-package",
          "@nest-boot/common",
          "@nest-boot/request-context",
          "@nest-boot/tanstack-start/runtime",
        ]),
      );
      expect(config.resolve.alias).toContainEqual({
        find: "virtual:tanstack-start-server-entry",
        replacement: normalizePath(join(directory, entry)),
      });
    } finally {
      vi.unstubAllEnvs();
      await rm(root, { recursive: true, force: true });
    }
  },
);
