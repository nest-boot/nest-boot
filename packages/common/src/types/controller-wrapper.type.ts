import type { ContainerModule } from "./container-module.type.js";

export type ControllerWrapper =
  ContainerModule["controllers"] extends Map<unknown, infer TWrapper>
    ? TWrapper
    : never;
