import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  build: { outDir: "dist/web" },
  resolve: { tsconfigPaths: true },
  ssr: { external: ["@nest-boot/request-context"] },
  plugins: [tailwindcss(), tanstackStart({ srcDirectory: "web" }), react()],
});
