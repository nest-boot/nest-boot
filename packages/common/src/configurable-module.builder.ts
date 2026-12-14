import { randomUUID } from "node:crypto";

import {
  ConfigurableModuleBuilder as NestConfigurableModuleBuilder,
  type ConfigurableModuleBuilderOptions as NestConfigurableModuleBuilderOptions,
  type ConfigurableModuleHost,
  type DynamicModule,
  Global,
  Module,
  type Provider,
} from "@nestjs/common";
import { GLOBAL_MODULE_METADATA } from "@nestjs/common/constants.js";
import { ModulesContainer } from "@nestjs/core";

const DEFAULT_METHOD_KEY = "register";

type SingletonConfigurableModuleBuilderOptions = Omit<
  NestConfigurableModuleBuilderOptions,
  "alwaysTransient"
>;

/**
 * Factory that creates Nest Boot configurable modules whose static module import
 * provides default preset behavior while `forRoot` / `forRootAsync` globally
 * supplies override options without duplicating the core module. Synchronous
 * registration accepts no arguments when built with default options.
 */
export class ConfigurableModuleBuilder<
  ModuleOptions = Record<string, unknown>,
  StaticMethodKey extends string = typeof DEFAULT_METHOD_KEY,
  FactoryClassMethodKey extends string = "create",
  ExtraModuleDefinitionOptions = object,
> {
  private readonly inner: NestConfigurableModuleBuilder<
    ModuleOptions,
    StaticMethodKey,
    FactoryClassMethodKey,
    ExtraModuleDefinitionOptions
  >;
  private readonly options: SingletonConfigurableModuleBuilderOptions;
  private readonly methodKey: string;
  private readonly userTransform?: (
    definition: DynamicModule,
    extras: ExtraModuleDefinitionOptions,
    optionsHost: DynamicModule,
  ) => DynamicModule;

  /**
   * Creates a new configurable module builder.
   * @param options - Optional module name and options token configuration.
   * @param state - Internal immutable builder chain state.
   * @param state.inner - Underlying NestJS configurable module builder.
   * @param state.methodKey - Configured static registration method name.
   * @param state.userTransform - Optional caller-supplied DynamicModule transform.
   */
  constructor(
    options: SingletonConfigurableModuleBuilderOptions = {},
    state?: {
      inner: NestConfigurableModuleBuilder<
        ModuleOptions,
        StaticMethodKey,
        FactoryClassMethodKey,
        ExtraModuleDefinitionOptions
      >;
      methodKey: string;
      userTransform?: (
        definition: DynamicModule,
        extras: ExtraModuleDefinitionOptions,
        optionsHost: DynamicModule,
      ) => DynamicModule;
    },
  ) {
    if ((options as NestConfigurableModuleBuilderOptions).alwaysTransient) {
      throw new Error(
        "ConfigurableModuleBuilder supports singleton root configuration only; alwaysTransient is not supported.",
      );
    }
    this.options = state ? options : { ...options };
    this.inner =
      state?.inner ??
      (new NestConfigurableModuleBuilder<ModuleOptions>(
        this.options,
      ) as unknown as NestConfigurableModuleBuilder<
        ModuleOptions,
        StaticMethodKey,
        FactoryClassMethodKey,
        ExtraModuleDefinitionOptions
      >);
    this.methodKey = state?.methodKey ?? DEFAULT_METHOD_KEY;
    this.userTransform = state?.userTransform;
  }

  /**
   * Registers extra DynamicModule definition options and an optional definition transform.
   * @param extras - Default values for extra options stripped from `MODULE_OPTIONS_TOKEN`.
   * @param transformDefinition - Optional transform receiving the outer module, extras, and the module hosting the options providers.
   * @returns A new builder carrying the configured extras.
   */
  setExtras<NextExtras>(
    extras: NextExtras,
    transformDefinition?: (
      definition: DynamicModule,
      extras: NextExtras,
      optionsHost: DynamicModule,
    ) => DynamicModule,
  ): ConfigurableModuleBuilder<
    ModuleOptions,
    StaticMethodKey,
    FactoryClassMethodKey,
    NextExtras
  > {
    return new ConfigurableModuleBuilder(this.options, {
      inner: this.inner.setExtras(extras),
      methodKey: this.methodKey,
      userTransform: transformDefinition,
    });
  }

  /**
   * Configures the static registration method name (for example `"forRoot"`).
   * @param key - Base static method name; `${key}Async` is generated alongside it.
   * @returns A new builder with the updated static method name.
   */
  setClassMethodName<NextMethodKey extends string>(
    key: NextMethodKey,
  ): ConfigurableModuleBuilder<
    ModuleOptions,
    NextMethodKey,
    FactoryClassMethodKey,
    ExtraModuleDefinitionOptions
  > {
    return new ConfigurableModuleBuilder(this.options, {
      inner: this.inner.setClassMethodName(key),
      methodKey: key,
      userTransform: this.userTransform,
    });
  }

  /**
   * Configures the method name implemented by `useClass` / `useExisting` options factories.
   * @param key - Factory method name (defaults to `"create"`).
   * @returns A new builder with the updated factory method name.
   */
  setFactoryMethodName<NextFactoryMethodKey extends string>(
    key: NextFactoryMethodKey,
  ): ConfigurableModuleBuilder<
    ModuleOptions,
    StaticMethodKey,
    NextFactoryMethodKey,
    ExtraModuleDefinitionOptions
  > {
    return new ConfigurableModuleBuilder(this.options, {
      inner: this.inner.setFactoryMethodName(key),
      methodKey: key,
      userTransform: this.userTransform,
    });
  }

  /**
   * Builds the configurable base class, options token, and inferred option type helpers.
   * @returns Configurable module host artifacts compatible with `@nestjs/common`.
   */
  build(): ConfigurableModuleHost<
    ModuleOptions,
    StaticMethodKey,
    FactoryClassMethodKey,
    ExtraModuleDefinitionOptions
  >;
  /**
   * Builds a module whose synchronous registration can omit the options argument.
   * @param defaultOptions - Options supplied when the caller omits the argument.
   * @returns The configurable module host with optional synchronous registration.
   */
  build(
    defaultOptions: ModuleOptions & Partial<ExtraModuleDefinitionOptions>,
  ): ConfigurableModuleHost<
    ModuleOptions,
    StaticMethodKey,
    FactoryClassMethodKey,
    ExtraModuleDefinitionOptions
  > & {
    ConfigurableModuleClass: Record<
      StaticMethodKey,
      (options?: typeof defaultOptions) => DynamicModule
    >;
  };
  build(
    defaultOptions?: ModuleOptions & Partial<ExtraModuleDefinitionOptions>,
  ) {
    const optionsModules = new WeakMap<
      DynamicModule["module"],
      DynamicModule["module"]
    >();

    /**
     * Reuses the named options module across registrations of the same class.
     * @param target - Module class invoking the registration method.
     * @returns The module hosting the target's root options.
     */
    function getOptionsModule(target: DynamicModule["module"]) {
      const existing = optionsModules.get(target);
      if (existing) {
        return existing;
      }

      @Global()
      @Module({})
      class OptionsModule {}

      Object.defineProperty(OptionsModule, "name", {
        value: `${target.name.replace(/Module$/, "")}OptionsModule`,
      });
      optionsModules.set(target, OptionsModule);
      return OptionsModule;
    }

    const registrationGuardToken = Symbol(
      "CONFIGURABLE_MODULE_REGISTRATION_GUARD",
    );
    const registrationIdToken = Symbol("CONFIGURABLE_MODULE_REGISTRATION_ID");
    const methodName = this.methodKey;
    const asyncMethodName = `${methodName}Async`;
    const userTransform = this.userTransform;

    const tokenHolder: { token?: string | symbol } = {};
    const configured = this.inner.setExtras(
      ((
        this.inner as unknown as {
          extras?: ExtraModuleDefinitionOptions;
        }
      ).extras ?? {}) as ExtraModuleDefinitionOptions,
      (innerDefinition, extras) => {
        const targetModule = innerDefinition.module;
        const optionsToken = tokenHolder.token;
        if (optionsToken === undefined) {
          throw new Error("Configurable module options token is uninitialized");
        }

        const registrationIdProvider: Provider = {
          provide: registrationIdToken,
          useValue: randomUUID(),
        };

        const isTargetGlobal = Boolean(
          Reflect.getMetadata(GLOBAL_MODULE_METADATA, targetModule),
        );

        const registrationGuardProvider: Provider = {
          provide: registrationGuardToken,
          inject: [ModulesContainer],
          useFactory: (modulesContainer: ModulesContainer) => {
            let count = 0;
            for (const candidate of modulesContainer.values()) {
              if (candidate.providers.has(registrationGuardToken)) {
                count += 1;
              }
            }
            if (count > 1) {
              throw new Error(
                `${targetModule.name}.${methodName}() / ${asyncMethodName}() was registered multiple times; register root options at most once.`,
              );
            }
            return true;
          },
        };

        const optionsHost: DynamicModule = {
          ...(isTargetGlobal ? {} : { global: true }),
          module: isTargetGlobal
            ? targetModule
            : getOptionsModule(targetModule),
          ...(innerDefinition.imports
            ? { imports: innerDefinition.imports }
            : {}),
          providers: [
            registrationIdProvider,
            registrationGuardProvider,
            ...(innerDefinition.providers ?? []),
          ],
          exports: [optionsToken],
        };
        const wrappedDefinition: DynamicModule = isTargetGlobal
          ? optionsHost
          : {
              module: targetModule,
              imports: [optionsHost, ...(innerDefinition.imports ?? [])],
            };

        return userTransform
          ? userTransform(wrappedDefinition, extras, optionsHost)
          : wrappedDefinition;
      },
    );

    const built = configured.build();
    tokenHolder.token = built.MODULE_OPTIONS_TOKEN;
    if (defaultOptions !== undefined) {
      const moduleClass = built.ConfigurableModuleClass;
      const register = moduleClass[methodName as `${StaticMethodKey}`];
      // Nest uses the calling subclass as the dynamic module target.
      Object.defineProperty(moduleClass, methodName, {
        value(this: typeof moduleClass, options = defaultOptions) {
          return Reflect.apply(register, this, [options]);
        },
      });
    }
    return built;
  }
}
