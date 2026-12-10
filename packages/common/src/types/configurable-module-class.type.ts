import type { ConfigurableModuleCls, DynamicModule } from "@nestjs/common";

/** Generated module base class with synchronous and asynchronous registration methods. */
export type ConfigurableModuleClass<
  Options,
  Method extends string,
  FactoryMethod extends string,
  Extras,
> = ConfigurableModuleCls<Options, Method, FactoryMethod, Extras> &
  Record<Method, (options?: Options & Partial<Extras>) => DynamicModule>;
