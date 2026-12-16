import app from "@nest-boot/eslint/app";
import { defineConfig } from "eslint/config";

export default defineConfig([
  { ignores: ["web/routeTree.gen.ts", "web/components/ui/**", ".tanstack/**"] },
  ...app,
  {
    files: ["web/**/*.{ts,tsx}"],
    ignores: ["web/**/*.server.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/*", "**/src/**", "@nestjs/*", "@nest-boot/*"],
              allowTypeImports: true,
              message: "Use the Start server context for Nest services.",
            },
          ],
        },
      ],
    },
  },
]);
