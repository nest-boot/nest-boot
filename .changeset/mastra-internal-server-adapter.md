---
"@nest-boot/mastra": minor
---

Keep the HTTP adapter private to `MastraServerModule.forRoot()` and `forRootAsync()`. Feature modules can import `MastraModule` to inject the shared `Mastra` runtime.
