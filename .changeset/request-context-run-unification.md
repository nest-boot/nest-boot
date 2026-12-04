---
"@nest-boot/request-context": minor
"@nest-boot/auth": patch
"@nest-boot/command": patch
"@nest-boot/queue": patch
---

Merge `RequestContext.child()` into `RequestContext.run(callback, contextOrOptions?)` with tri-state `parent` semantics (`undefined` inherits the active context, `null` detaches into a root context, and a `RequestContext` instance sets a custom parent), replace `dependencyResolver` with `moduleRef?: ModuleRef` (preferring local `moduleRef` before falling back to parents), remove the unused `CreateRequestContext` decorator and `MethodArgs` type, roll back `registerMiddleware()` on circular dependencies, and migrate all internal callers, tests, and bilingual docs.
