---
"@nest-boot/mastra": minor
---

Unify `BaseAgent(definition)` as a class factory alongside `BaseTool`, `BaseStep`, and `BaseWorkflow` (taking static `id?`, `name`, `description?` with `super(config)` owning runtime DI options), enforce `@nest-boot/common` compile-time identifier contracts on custom `id` values (`SnakeCaseIdentifier` for `BaseTool`; `KebabCaseIdentifier` for `BaseAgent`, `BaseWorkflow`, and `BaseStep`), strip trailing role suffixes (`Tool`, `Agent`, `Step`, `Workflow`) when deriving default IDs (`snake_case` for tools, `kebab-case` for agents/steps/workflows, falling back to the full formatted name when the class name equals the suffix), allow `BaseAgent` `config.tools`, `config.agents`, and `config.workflows` to accept static or dynamic arrays automatically keyed by `id`, and add `{ modules }` filtering to `MastraManager.getTools()`, `getAgents()`, and `getWorkflows()`.
