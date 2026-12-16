import { defineConfig, loadEnv } from "vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const config = defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const backend = { target: env.API_URL ?? "http://127.0.0.1:4000" };

  return {
    // Local development and E2E servers run concurrently in this worktree.
    cacheDir: `node_modules/.vite/${mode}`,
    resolve: {
      tsconfigPaths: true,
    },
    plugins: [
      mode === "development" && devtools(),
      tailwindcss(),
      tanstackStart({
        spa: {
          enabled: true,
        },
        router: {
          routesDirectory: "./app",
          indexToken: "page",
          routeToken: "layout",
          routeFileIgnorePattern:
            "^(?=.*\\.)((?!.*(?:^|\\/)(?:page|layout|__root)\\.(?:t|j)sx?$).)*$",
        },
      }),
      viteReact(),
    ],
    // Keep both modes on the public origin used for auth callbacks and MCP discovery.
    preview: { port: 3000, strictPort: true },
    server: {
      port: 3000,
      strictPort: true,
      proxy: {
        "^/(graphql|mcp|agent/chat|health|metrics)/?([?]|$)": backend,
        "^/api/auth([/?]|$)": backend,
        "/.well-known/": backend,
        "/files/": backend,
      },
    },
  };
});

export default config;
