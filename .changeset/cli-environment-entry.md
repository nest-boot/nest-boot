---
"@nest-boot/command": minor
---

Use `ConfigService.isProduction` to choose the CLI entry. The CLI now reads the working directory’s optional `.env` before selecting an entry. Call `runCli()` without arguments. The `RunCliOptions` type and its `cwd` and `production` options have been removed. Set `NODE_ENV=production` to prefer `dist/cli.js`. To target another application, run `pnpm --dir path/to/app exec nb`.
