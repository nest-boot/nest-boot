---
"@nest-boot/command": minor
---

Run TypeScript CLI entries with Vite instead of ts-node. Install Vite ^8.3.8 as a development dependency and use top-level `await CommandFactory.run(AppModule)` in `src/cli.ts`. The CLI supports tsconfig paths and `import.meta.glob` without loading web plugins. Compiled `dist/cli.js` still runs directly in Node without Vite.
