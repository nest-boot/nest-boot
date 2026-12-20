import { tanstackStart } from "@nest-boot/tanstack-start";
import { nestBoot } from "@nest-boot/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: process.env.HOST ?? "127.0.0.1",
    port: Number(process.env.PORT ?? 3101),
    strictPort: true,
  },
  plugins: [tailwindcss(), nestBoot(), tanstackStart(), react()],
});
