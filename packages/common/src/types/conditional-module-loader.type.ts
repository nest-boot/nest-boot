import type { DynamicModule, Type } from "@nestjs/common";

/**
 * Deferred factory returning the module class or dynamic module definition
 * to load when `ConditionalModule.registerWhen` evaluates to `true`.
 */
export type ConditionalModuleLoader = () =>
  | Type<unknown>
  | DynamicModule
  | Promise<Type<unknown> | DynamicModule>;
