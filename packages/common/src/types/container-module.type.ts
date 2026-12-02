import { ModulesContainer } from "@nestjs/core";

export type ContainerModule =
  ModulesContainer extends Map<string, infer TModule> ? TModule : never;
