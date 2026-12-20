import { nestBoot } from "@nest-boot/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [nestBoot()],
});
