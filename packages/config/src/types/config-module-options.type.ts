import type { ConfigModuleOptions as BaseConfigModuleOptions } from "@nestjs/config";

/** Options accepted by `ConfigModule.forRoot` and `ConfigModule.forRootAsync` (register namespaced factories via `ConfigModule.forFeature`). */
export type ConfigModuleOptions = Omit<
  BaseConfigModuleOptions,
  "isGlobal" | "load"
>;
