import type { ContainerModule } from "./container-module.type.js";

export type ProviderWrapper =
  ContainerModule["providers"] extends Map<unknown, infer TWrapper>
    ? TWrapper
    : never;
