---
"@nest-boot/mastra": minor
---

**Breaking TypeScript change in v8.** Configure `BaseAgent` with instance arrays or synchronous or asynchronous callbacks returning arrays for `tools`, `agents` and `workflows`. Replace keyed inputs such as `tools: { list: listIssuesTool }` with `tools: [listIssuesTool]` and update references to use each instance's ID. Already compiled agents retain their existing keyed records at runtime.
