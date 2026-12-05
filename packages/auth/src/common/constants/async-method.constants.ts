/** Internal metadata key marking a wrapped `async` method so stacked decorators preserve Promise rejection semantics. */
export const ASYNC_METHOD_METADATA = Symbol("auth:async-method");
