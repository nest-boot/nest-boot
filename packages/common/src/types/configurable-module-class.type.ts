import type { ConfigurableModuleCls, DynamicModule } from "@nestjs/common";

// Use a method signature so existing modules can keep explicit registration overrides.
type SynchronousRegistration<Options> = {
  register(
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- Check whether the literal {} is a valid options value.
    ...args: {} extends Options ? [options?: Options] : [options: Options]
  ): DynamicModule;
}["register"];

/** Generated module base class with synchronous and asynchronous registration methods. */
export type ConfigurableModuleClass<
  Options,
  Method extends string,
  FactoryMethod extends string,
  Extras,
> = ConfigurableModuleCls<Options, Method, FactoryMethod, Extras> &
  Record<Method, SynchronousRegistration<Options & Partial<Extras>>>;
