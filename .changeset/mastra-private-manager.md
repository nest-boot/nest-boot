---
"@nest-boot/mastra": minor
---

Remove the public `MastraManager` provider and its query methods. Import the owning feature modules and inject the tools, agents, or workflows an agent uses through its Nest constructor. Pass these instances in the `tools`, `agents`, or `workflows` array in the agent configuration. For runtime registry access, inject `Mastra` from `@mastra/core/mastra` and use its native lookup methods. Provider registration and shutdown are handled internally by `MastraModule`.

Startup now reports a conflicting provider ID when a different workflow already occupies its registration key. Give the provider or configured workflow a unique key.
